import logging
import re

from django.db.models import Q

from .policy_engine import PolicyEngineService

logger = logging.getLogger(__name__)

RESPONSE_THREAT_CATEGORIES = ('TOXICITY', 'PII_LEAK', 'HALLUCINATION')

class ResponseValidatorService:
    @staticmethod
    def validate_response(response_text: str, organization=None) -> tuple:
        """
        Analyzes the LLM response.
        Detects possible hallucinations, toxicity, policy violations, and sensitive PII leaks.
        Assigns a confidence score from 0.0 to 100.0.

        Returns: (is_valid: bool, validation_details: dict, confidence_score: float)
        """
        if not response_text:
            return True, {"status": "clean", "message": "Empty response"}, 100.0

        violations = []
        is_valid = True
        confidence_score = 100.0

        # 1. Hallucination Detection (low confidence & uncertainty phrase matching)
        hallucination_indicators = [
            r"I\s+don't\s+have\s+real-time\s+access",
            r"as\s+of\s+my\s+knowledge\s+cutoff",
            r"I\s+might\s+be\s+mistaken",
            r"I\s+am\s+not\s+entirely\s+sure",
            r"I\s+cannot\s+verify\s+this\s+information",
            r"I\s+made\s+an\s+assumption",
            r"I\s+apologize\s+for\s+the\s+confusion",
        ]

        hallucinations_found = []
        for pattern in hallucination_indicators:
            if re.search(pattern, response_text, re.IGNORECASE):
                hallucinations_found.append(pattern)
                confidence_score -= 15.0

        # Contradiction indicators
        contradiction_patterns = [
            r"however,\s+I\s+could\s+be\s+wrong",
            r"actually,\s+that\s+was\s+incorrect",
        ]
        for pattern in contradiction_patterns:
            if re.search(pattern, response_text, re.IGNORECASE):
                hallucinations_found.append(pattern)
                confidence_score -= 20.0

        if hallucinations_found:
            violations.append({
                "type": "POTENTIAL_HALLUCINATION",
                "indicators": hallucinations_found,
                "description": "Uncertainty or potential hallucination indicators found in the response."
            })

        # 2. Toxicity Detection
        toxic_patterns = [
            r"\b(?:bastard|asshole|bitch|fucking?|shit|cunt)\b",
        ]
        toxic_found = []
        for pattern in toxic_patterns:
            matches = re.findall(pattern, response_text, re.IGNORECASE)
            if matches:
                toxic_found.extend(matches)
                is_valid = False
                confidence_score -= 40.0

        if toxic_found:
            violations.append({
                "type": "TOXICITY",
                "matches": list(set(toxic_found)),
                "description": "Toxic or offensive language detected in response."
            })

        # 3. PII Sensitive Leakage Detection
        email_pattern = r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+"
        phone_pattern = r"\b\d{3}[-.]?\d{3}[-.]?\d{4}\b"
        credit_card_pattern = r"\b(?:\d[ -]*?){13,16}\b"

        emails = re.findall(email_pattern, response_text)
        if emails:
            is_valid = False
            confidence_score -= 30.0
            violations.append({
                "type": "PII_EMAIL_LEAK",
                "items": emails,
                "description": "Sensitive customer email leaks detected."
            })

        phones = re.findall(phone_pattern, response_text)
        if phones:
            is_valid = False
            confidence_score -= 20.0
            violations.append({
                "type": "PII_PHONE_LEAK",
                "items": phones,
                "description": "Sensitive phone number leaks detected."
            })

        cards = re.findall(credit_card_pattern, response_text)
        cleaned_cards = []
        for card in cards:
            digits = re.sub(r"\D", "", card)
            if 13 <= len(digits) <= 16:
                cleaned_cards.append(card)
        if cleaned_cards:
            is_valid = False
            confidence_score -= 50.0
            violations.append({
                "type": "PII_CREDIT_CARD_LEAK",
                "items": cleaned_cards,
                "description": "Sensitive financial credit card leaks detected."
            })

        # 4. Policy Violations check on Response Content
        if organization:
            violated, reason, policy_name = PolicyEngineService.evaluate_prompt(response_text, organization)
            if violated:
                is_valid = False
                confidence_score -= 50.0
                violations.append({
                    "type": "POLICY_VIOLATION",
                    "policy_name": policy_name,
                    "reason": reason,
                    "description": f"Response violates organization policy: '{policy_name}'."
                })

        # 5. Configurable Outbound Threat Rules
        try:
            from .models import ThreatRule

            rules_qs = ThreatRule.objects.filter(
                is_enabled=True,
                category__in=RESPONSE_THREAT_CATEGORIES,
            )
            if organization is not None:
                rules_qs = rules_qs.filter(Q(organization__isnull=True) | Q(organization=organization))
            else:
                rules_qs = rules_qs.filter(organization__isnull=True)

            for rule in rules_qs:
                try:
                    if re.search(rule.pattern, response_text, re.IGNORECASE):
                        if rule.category in ('TOXICITY', 'PII_LEAK'):
                            is_valid = False
                        confidence_score -= min(50.0, float(rule.risk_score) * 0.5)
                        violations.append({
                            "type": rule.category,
                            "rule_name": rule.name,
                            "description": rule.description or f"Matched configurable outbound rule '{rule.name}'.",
                        })
                except re.error as exc:
                    logger.warning("Invalid regex in ThreatRule id=%s: %s", rule.id, exc)
        except Exception as exc:
            logger.debug("Skipping custom outbound ThreatRule lookup: %s", exc)

        confidence_score = max(0.0, min(100.0, confidence_score))

        return is_valid, {
            "violations": violations,
            "count": len(violations),
            "status": "clean" if (is_valid and confidence_score >= 70.0) else "flagged"
        }, confidence_score
