import logging
from django.utils import timezone
from .models import RequestLog
from .policy_engine import PolicyEngineService
from .threat_detection import ThreatDetectionService

logger = logging.getLogger(__name__)

class ConstraintSatisfactionSolver:
    @staticmethod
    def check_constraints(user, organization, application, prompt):
        """
        Verify that all required constraints are satisfied.
        A request should only be processed if every constraint is fulfilled.

        Returns: (all_satisfied: bool, passed: list, failed: list, fail_reason: str)
        """
        passed = []
        failed = []
        fail_reason = ""

        # 1. User is authenticated
        if user and user.is_authenticated:
            passed.append("user_authenticated")
        else:
            failed.append("user_authenticated")
            if not fail_reason:
                fail_reason = "User is not authenticated."

        # 2. Organization is active
        if organization and organization.settings.get("is_active", True):
            passed.append("org_active")
        else:
            failed.append("org_active")
            if not fail_reason:
                fail_reason = "Organization is inactive or not found."

        # 3. User has sufficient permissions
        if user and user.is_authenticated and (
            user.is_superuser or (
                user.organization == organization and user.role in ['admin', 'manager', 'user']
            )
        ):
            passed.append("sufficient_permissions")
        else:
            failed.append("sufficient_permissions")
            if not fail_reason:
                fail_reason = "User has insufficient permissions or organization mismatch."

        # 4. Organization policy allows the request
        policy_violated = False
        policy_reason = ""
        if organization:
            violated, reason, policy_name = PolicyEngineService.evaluate_prompt(prompt, organization)
            if violated:
                policy_violated = True
                policy_reason = f"Policy violation: {reason} (Policy: '{policy_name}')"

        if not policy_violated:
            passed.append("policy_allows_request")
        else:
            failed.append("policy_allows_request")
            if not fail_reason:
                fail_reason = policy_reason

        # 5. API quota is available
        quota_available = True
        if organization:
            today = timezone.now().date()
            daily_count = RequestLog.objects.filter(organization=organization, created_at__date=today).count()
            quota_limit = organization.settings.get("api_quota_limit", 100)
            if daily_count >= quota_limit:
                quota_available = False

        if quota_available:
            passed.append("api_quota_available")
        else:
            failed.append("api_quota_available")
            if not fail_reason:
                fail_reason = "API quota exceeded for today."

        # 6. Threat level is acceptable
        threat_detected = False
        threat_score = 0.0
        if prompt:
            is_threat, details = ThreatDetectionService.scan_prompt(prompt)
            threat_score = details.get("risk_score", 0.0)
            if is_threat or threat_score >= 50.0:
                threat_detected = True

        if not threat_detected:
            passed.append("threat_level_acceptable")
        else:
            failed.append("threat_level_acceptable")
            if not fail_reason:
                fail_reason = f"Threat level unacceptable. Risk score: {threat_score}."

        # 7. Selected AI model is available
        model_available = False
        supported_providers = {'openai', 'gemini', 'claude', 'nvidia'}
        if application and application.provider in supported_providers and application.model_name:
            model_available = True

        if model_available:
            passed.append("ai_model_available")
        else:
            failed.append("ai_model_available")
            if not fail_reason:
                fail_reason = "Selected AI model is not configured or is unavailable."

        all_satisfied = len(failed) == 0
        return all_satisfied, passed, failed, fail_reason
