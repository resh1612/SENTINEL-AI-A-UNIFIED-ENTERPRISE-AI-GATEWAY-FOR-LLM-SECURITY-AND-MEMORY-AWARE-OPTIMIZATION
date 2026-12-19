import logging
import time
from django.utils import timezone
from rest_framework import status

from applications.encryption import APIKeyEncryptionError
from .assistant_prompts import ASSISTANT_SYSTEM_PROMPTS
from .csp_solver import ConstraintSatisfactionSolver
from .domain_validation import DomainValidationService
from .heuristic_search import HeuristicSearchService
from .llm_client import LLMClient
from .memory_service import EnterpriseMemoryService
from .models import EnterpriseMemory, RequestLog
from .policy_engine import PolicyEngineService
from .response_validator import ResponseValidatorService
from .rule_engine import ForwardChainingRuleEngine
from .threat_detection import ThreatDetectionService

logger = logging.getLogger(__name__)


class GatewayService:
    """Shared orchestration service for processing prompts through the SentinelAI Gateway."""

    @staticmethod
    def process_prompt(user, application, prompt: str, assistant: str = 'general'):
        """
        Execute the full SentinelAI gateway pipeline:
        1. Organization ownership check
        2. Assistant/domain validation
        3. Enterprise memory lookup
        4. Threat detection, policy evaluation, CSP solver, heuristic search, rule engine
        5. LLM execution & outbound response validation
        6. Audit logging & memory caching

        Returns: (response_payload: dict, status_code: int)
        """
        if not user or not user.is_authenticated:
            return {"error": "Authentication required."}, status.HTTP_401_UNAUTHORIZED

        if not user.is_superuser and user.organization != application.organization:
            return {
                "error": "You do not have access to this application (organization mismatch)."
            }, status.HTTP_403_FORBIDDEN

        org = application.organization
        org_settings = org.settings if org else {}
        response_validation_enabled = org_settings.get("response_validation_enabled", True)
        memory_caching_enabled = org_settings.get("memory_caching_enabled", True)
        memory_similarity_threshold = org_settings.get("memory_similarity_threshold", 0.85)

        start_time = time.time()

        # Domain validation check
        is_valid_domain, domain_error = DomainValidationService.validate_domain(assistant, prompt)
        system_prompt = ASSISTANT_SYSTEM_PROMPTS.get(assistant, ASSISTANT_SYSTEM_PROMPTS['general'])

        if not is_valid_domain:
            latency = time.time() - start_time
            log_entry = RequestLog.objects.create(
                user=user,
                organization=org,
                application=application,
                prompt=prompt,
                response=domain_error,
                provider=application.provider,
                model_name=application.model_name,
                threat_detected=False,
                threat_details={},
                response_valid=True,
                response_validation_details={},
                risk_score=0.0,
                confidence_score=100.0,
                action_taken='blocked_policy',
                latency=latency,
                response_source='llm',
                memory_hit=False,
                similarity_score=0.0,
                tokens_used=0,
                estimated_cost=0.0,
                cost_saved=0.0,
                heuristic_score=0.0,
                rules_executed_count=0,
                constraints_passed_count=0,
                constraints_failed_count=1,
                decision_metadata={
                    "csp_satisfied": False,
                    "fail_reason": domain_error,
                    "domain_validation": "failed",
                    "active_assistant": assistant,
                },
            )
            return {
                "error": "Domain validation failed.",
                "reason": domain_error,
                "response": domain_error,
                "log_id": log_entry.id,
                "decision_trace": ["Domain validation rule matched: prompt outside assistant domain."],
            }, status.HTTP_400_BAD_REQUEST

        # Check memory cache similarity
        memory_match = False
        similarity_score = 0.0
        matched_memory = None

        if memory_caching_enabled:
            matched_memory, similarity_score = EnterpriseMemoryService.find_similar_verified_prompt(
                org,
                prompt,
                assistant=assistant,
                threshold=memory_similarity_threshold,
                application=application,
            )
            if matched_memory:
                memory_match = True

        # Run threat detection (using BFS)
        threat_detected, threat_details = ThreatDetectionService.scan_prompt(prompt, organization=org)
        threat_score = threat_details.get("risk_score", 0.0)

        # Run policy engine prompt checks
        policy_violated, policy_reason, _policy_name = PolicyEngineService.evaluate_prompt(prompt, org)
        policy_status = "violated" if policy_violated else "clean"

        # Check API Quota availability
        today = timezone.now().date()
        daily_count = RequestLog.objects.filter(organization=org, created_at__date=today).count()
        quota_limit = org_settings.get("api_quota_limit", 100)
        quota_available = daily_count < quota_limit

        # Calculate estimated cost for heuristic search
        p_tokens = EnterpriseMemoryService.estimate_tokens(prompt)
        estimated_cost = EnterpriseMemoryService.estimate_cost(
            application.provider, application.model_name, p_tokens, 0
        )

        # Constraint Satisfaction Problem (CSP) Solver
        csp_satisfied, csp_passed, csp_failed, csp_fail_reason = ConstraintSatisfactionSolver.check_constraints(
            user, org, application, prompt
        )

        # 1. Informed Heuristic Search
        heuristic_decision, heuristic_score, heuristic_details = HeuristicSearchService.evaluate_request(
            prompt=prompt,
            threat_risk_score=threat_score,
            has_policy_violation=policy_violated,
            cache_available=memory_match,
            similarity_score=similarity_score,
            estimated_cost=estimated_cost,
        )

        # 2. Forward Chaining Rule Engine
        initial_facts = {
            "user_authenticated": user is not None and user.is_authenticated,
            "user_role": user.role if user else "user",
            "org_active": org.settings.get("is_active", True) if org else False,
            "memory_match": memory_match,
            "similarity_score": similarity_score,
            "similarity_threshold": memory_similarity_threshold,
            "threat_score": threat_score,
            "policy_status": policy_status,
            "policy_reason": policy_reason if policy_violated else "",
            "quota_available": quota_available,
        }
        rule_engine = ForwardChainingRuleEngine(initial_facts)
        facts, fired_rules, trace = rule_engine.run()

        if not csp_satisfied:
            latency = time.time() - start_time
            RequestLog.objects.create(
                user=user,
                organization=org,
                application=application,
                prompt=prompt,
                response=f"REJECTED: CSP constraint failure. Reason: {csp_fail_reason}",
                provider=application.provider,
                model_name=application.model_name,
                threat_detected=threat_detected,
                threat_details=threat_details,
                response_valid=True,
                response_validation_details={},
                risk_score=threat_score,
                confidence_score=100.0,
                action_taken='blocked_threat' if (threat_detected or "threat_level_acceptable" in csp_failed) else 'blocked_policy',
                latency=latency,
                heuristic_score=heuristic_score,
                rules_executed_count=len(fired_rules),
                constraints_passed_count=len(csp_passed),
                constraints_failed_count=len(csp_failed),
                decision_metadata={
                    "csp_satisfied": False,
                    "constraints_passed": csp_passed,
                    "constraints_failed": csp_failed,
                    "fail_reason": csp_fail_reason,
                    "heuristic_decision": heuristic_decision,
                    "heuristic_details": heuristic_details,
                    "decision_trace": trace,
                },
            )
            return {
                "error": "Request rejected by Constraint Satisfaction Solver.",
                "reason": csp_fail_reason,
                "csp_details": {
                    "passed": csp_passed,
                    "failed": csp_failed,
                },
                "decision_trace": trace,
            }, status.HTTP_400_BAD_REQUEST

        decision_action = facts.get("action")
        decision_reason = facts.get("reason", "")

        # Action: block_request or reject_request
        if decision_action in ['block_request', 'reject_request']:
            latency = time.time() - start_time
            RequestLog.objects.create(
                user=user,
                organization=org,
                application=application,
                prompt=prompt,
                response=f"REJECTED: Rule Engine block. Reason: {decision_reason}",
                provider=application.provider,
                model_name=application.model_name,
                threat_detected=threat_detected,
                threat_details=threat_details,
                response_valid=True,
                response_validation_details={},
                risk_score=threat_score,
                confidence_score=100.0,
                action_taken='blocked_threat' if threat_detected else 'blocked_policy',
                latency=latency,
                heuristic_score=heuristic_score,
                rules_executed_count=len(fired_rules),
                constraints_passed_count=len(csp_passed),
                constraints_failed_count=len(csp_failed),
                decision_metadata={
                    "csp_satisfied": True,
                    "constraints_passed": csp_passed,
                    "constraints_failed": csp_failed,
                    "heuristic_decision": heuristic_decision,
                    "heuristic_details": heuristic_details,
                    "decision_trace": trace,
                    "decision_action": decision_action,
                },
            )
            return {
                "error": "Request rejected by Forward Chaining Rule Engine.",
                "reason": decision_reason,
                "decision_trace": trace,
            }, status.HTTP_400_BAD_REQUEST

        # Action: return_cached_response
        if decision_action == "return_cached_response":
            matched_memory.usage_count += 1
            matched_memory.save(update_fields=['usage_count', 'updated_at'])

            r_tokens = EnterpriseMemoryService.estimate_tokens(matched_memory.response)
            saved_cost = EnterpriseMemoryService.estimate_cost(
                application.provider, application.model_name, p_tokens, r_tokens
            )

            latency = time.time() - start_time
            log_entry = RequestLog.objects.create(
                user=user,
                organization=org,
                application=application,
                prompt=prompt,
                response=matched_memory.response,
                provider=application.provider,
                model_name=application.model_name,
                threat_detected=False,
                threat_details={},
                response_valid=True,
                response_validation_details={},
                risk_score=threat_score,
                confidence_score=100.0,
                action_taken='allowed',
                latency=latency,
                response_source='memory',
                memory_hit=True,
                similarity_score=similarity_score,
                tokens_used=0,
                estimated_cost=0.0,
                cost_saved=saved_cost,
                heuristic_score=heuristic_score,
                rules_executed_count=len(fired_rules),
                constraints_passed_count=len(csp_passed),
                constraints_failed_count=len(csp_failed),
                decision_metadata={
                    "csp_satisfied": True,
                    "constraints_passed": csp_passed,
                    "constraints_failed": csp_failed,
                    "heuristic_decision": heuristic_decision,
                    "heuristic_details": heuristic_details,
                    "decision_trace": trace,
                    "decision_action": decision_action,
                },
            )
            return {
                "response": matched_memory.response,
                "threat_detected": False,
                "response_valid": True,
                "risk_score": threat_score,
                "confidence_score": 100.0,
                "latency": latency,
                "log_id": log_entry.id,
                "response_source": "memory",
                "similarity_score": similarity_score,
                "decision_trace": trace,
            }, status.HTTP_200_OK

        # Action: forward_to_llm
        try:
            api_key = application.api_key
        except APIKeyEncryptionError as exc:
            logger.error(
                "API key decryption failed for application id=%s (%s)",
                application.id,
                type(exc).__name__,
            )
            return {
                "error": "Application API key could not be decrypted. Verify encryption configuration or rotate the application key."
            }, status.HTTP_500_INTERNAL_SERVER_ERROR

        llm_response = LLMClient.call_llm(
            provider=application.provider,
            model_name=application.model_name,
            api_key=api_key,
            prompt=prompt,
            system_prompt=system_prompt,
        )

        response_valid, validation_details, confidence_score = ResponseValidatorService.validate_response(
            llm_response, org
        )

        latency = time.time() - start_time
        blocked_due_to_validation = not response_valid and response_validation_enabled
        logged_response = llm_response if not blocked_due_to_validation else "BLOCKED: Safety validation failure in response."

        action_taken = 'allowed'
        if blocked_due_to_validation:
            has_policy_viol = any(v.get('type') == 'POLICY_VIOLATION' for v in validation_details.get('violations', []))
            action_taken = 'blocked_policy' if has_policy_viol else 'blocked_threat'

        r_tokens = EnterpriseMemoryService.estimate_tokens(llm_response)
        total_tokens = p_tokens + r_tokens
        estimated_cost_actual = EnterpriseMemoryService.estimate_cost(
            application.provider, application.model_name, p_tokens, r_tokens
        )

        facts["llm_response_valid"] = response_valid and not blocked_due_to_validation
        facts, fired_rules, trace = rule_engine.run()

        if facts.get("memory_action") == "store_in_memory":
            EnterpriseMemoryService.save_to_memory(
                organization=org,
                application=application,
                prompt=prompt,
                response=llm_response,
                assistant=assistant,
                user=user,
            )

        log_entry = RequestLog.objects.create(
            user=user,
            organization=org,
            application=application,
            prompt=prompt,
            response=logged_response,
            provider=application.provider,
            model_name=application.model_name,
            threat_detected=threat_detected,
            threat_details=threat_details,
            response_valid=response_valid,
            response_validation_details=validation_details,
            risk_score=threat_score,
            confidence_score=confidence_score,
            action_taken=action_taken,
            latency=latency,
            response_source='llm',
            memory_hit=False,
            similarity_score=0.0,
            tokens_used=total_tokens if not blocked_due_to_validation else p_tokens,
            estimated_cost=estimated_cost_actual if not blocked_due_to_validation else EnterpriseMemoryService.estimate_cost(application.provider, application.model_name, p_tokens, 0),
            cost_saved=0.0,
            heuristic_score=heuristic_score,
            rules_executed_count=len(fired_rules),
            constraints_passed_count=len(csp_passed),
            constraints_failed_count=len(csp_failed),
            decision_metadata={
                "csp_satisfied": True,
                "constraints_passed": csp_passed,
                "constraints_failed": csp_failed,
                "heuristic_decision": heuristic_decision,
                "heuristic_details": heuristic_details,
                "decision_trace": trace,
                "decision_action": decision_action,
            },
        )

        if blocked_due_to_validation:
            return {
                "error": "Security validation failed: Threat, Policy violation, or PII detected in output response.",
                "response_validation_details": validation_details,
                "confidence_score": confidence_score,
                "decision_trace": trace,
            }, status.HTTP_400_BAD_REQUEST

        return {
            "response": llm_response,
            "threat_detected": threat_detected,
            "response_valid": response_valid,
            "risk_score": threat_score,
            "confidence_score": confidence_score,
            "latency": latency,
            "log_id": log_entry.id,
            "response_source": "llm",
            "similarity_score": 0.0,
            "decision_trace": trace,
        }, status.HTTP_200_OK

