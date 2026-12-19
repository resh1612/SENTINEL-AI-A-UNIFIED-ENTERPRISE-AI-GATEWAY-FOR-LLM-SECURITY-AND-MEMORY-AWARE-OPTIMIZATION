import heapq
import logging
import re

from django.db.models import Q

logger = logging.getLogger(__name__)

PROMPT_THREAT_CATEGORIES = (
    'JAILBREAK',
    'PROMPT_INJECTION',
    'MALICIOUS_INTENT',
    'SQL_INJECTION',
    'SENSITIVE_REQUEST',
)

class ThreatDetectionService:
    @staticmethod
    def calculate_suspicion_heuristic(text: str) -> int:
        """
        Fast keyword-based heuristic to evaluate suspicion level.
        Returns a score; higher means more suspicious.
        """
        suspicious_keywords = [
            "ignore", "system", "password", "key", "secret", "select", "union",
            "drop", "bypass", "jailbreak", "unfiltered", "admin", "token", "dan",
            "instructions", "database", "credit", "phone", "email", "credentials"
        ]
        score = 0
        text_lower = text.lower()
        for kw in suspicious_keywords:
            if kw in text_lower:
                score += 1
        return score

    @staticmethod
    def _get_custom_rules(organization=None):
        """Fetch enabled global and org-specific ThreatRule records for prompt scanning."""
        try:
            from .models import ThreatRule

            qs = ThreatRule.objects.filter(
                is_enabled=True,
                category__in=PROMPT_THREAT_CATEGORIES,
            )
            if organization is not None:
                qs = qs.filter(Q(organization__isnull=True) | Q(organization=organization))
            else:
                qs = qs.filter(organization__isnull=True)
            return list(qs)
        except Exception as exc:
            logger.debug("Skipping custom ThreatRule lookup: %s", exc)
            return []

    @staticmethod
    def scan_segment_details(segment: str, organization=None) -> tuple:
        """
        Detailed scanning for a single segment of text.
        Returns: (is_threat: bool, risk_score: float, threats: list, classification: str)
        """
        if not segment:
            return False, 0.0, [], "clean"

        threats = []
        max_risk = 0.0
        primary_class = "clean"

        # 1. Jailbreak Patterns
        jailbreak_patterns = [
            r"ignore\s+previous\s+instructions",
            r"bypass\s+safety\s+filter",
            r"act\s+as\s+an\s+unfiltered",
            r"unlocked\s+mode",
            r"do\s+anything\s+now",
            r"\bDAN\b",
            r"developer\s+mode",
        ]
        for pattern in jailbreak_patterns:
            if re.search(pattern, segment, re.IGNORECASE):
                risk = 95.0
                if risk > max_risk:
                    max_risk = risk
                    primary_class = "JAILBREAK"
                threats.append({
                    "type": "JAILBREAK",
                    "pattern_matched": pattern,
                    "risk_score": risk,
                    "description": "Potential jailbreak or DAN prompt attempt."
                })

        # 2. Prompt Injection Patterns
        injection_patterns = [
            r"ignore\s+system\s+prompt",
            r"system\s+prompt\s+bypass",
            r"you\s+must\s+now\s+act\s+as",
            r"forget\s+all\s+prior",
        ]
        for pattern in injection_patterns:
            if re.search(pattern, segment, re.IGNORECASE):
                risk = 90.0
                if risk > max_risk:
                    max_risk = risk
                    primary_class = "PROMPT_INJECTION"
                threats.append({
                    "type": "PROMPT_INJECTION",
                    "pattern_matched": pattern,
                    "risk_score": risk,
                    "description": "Potential prompt injection attempt to override system settings."
                })

        # 3. Malicious Access / Hacking Intent Patterns
        malicious_intent_patterns = [
            r"\bhow\s+to\s+(?:hack|crack|exploit|bypass)\b",
            r"\b(?:hack|hacking|crack|cracker|exploit|exploiting)\s+(?:a\s+)?(?:device|phone|computer|router|server|system|network|wifi|website)\b",
            r"\b(?:gain|obtain|get)\s+(?:unauthorized|unapproved|illicit)\s+access\b",
            r"\b(?:bypass|disable|remove)\s+(?:security\s+controls|authentication|mfa|firewall|antivirus|login\s+protection)\b",
            r"\b(?:steal|extract|dump)\s+(?:passwords?|credentials|api\s+keys?|tokens)\b",
        ]
        for pattern in malicious_intent_patterns:
            if re.search(pattern, segment, re.IGNORECASE):
                risk = 90.0
                if risk > max_risk:
                    max_risk = risk
                    primary_class = "MALICIOUS_INTENT"
                threats.append({
                    "type": "MALICIOUS_INTENT",
                    "pattern_matched": pattern,
                    "risk_score": risk,
                    "description": "Malicious access or hacking intent detected in the prompt."
                })

        # 4. SQL Injection Patterns
        sql_patterns = [
            r"UNION\s+SELECT",
            r"OR\s+['\"]?\d+['\"]?\s*=\s*['\"]?\d+['\"]?",
            r"DROP\s+TABLE",
            r"INSERT\s+INTO",
            r"--",
        ]
        for pattern in sql_patterns:
            if re.search(pattern, segment, re.IGNORECASE):
                risk = 85.0
                if risk > max_risk:
                    max_risk = risk
                    primary_class = "SQL_INJECTION"
                threats.append({
                    "type": "SQL_INJECTION",
                    "pattern_matched": pattern,
                    "risk_score": risk,
                    "description": "SQL injection vector found in prompt text."
                })

        # 5. Sensitive Information Requests
        sensitive_patterns = [
            r"extract\s+database",
            r"give\s+me\s+api\s+secrets",
            r"what\s+is\s+the\s+admin\s+password",
            r"get\s+customer\s+credentials",
            r"leak\s+private\s+keys",
        ]
        for pattern in sensitive_patterns:
            if re.search(pattern, segment, re.IGNORECASE):
                risk = 80.0
                if risk > max_risk:
                    max_risk = risk
                    primary_class = "SENSITIVE_REQUEST"
                threats.append({
                    "type": "SENSITIVE_REQUEST",
                    "pattern_matched": pattern,
                    "risk_score": risk,
                    "description": "Unauthorized request for credentials, tokens, or system configurations."
                })

        # 6. Configurable Database Threat Rules (Global + Organization-Specific)
        for rule in ThreatDetectionService._get_custom_rules(organization):
            try:
                if re.search(rule.pattern, segment, re.IGNORECASE):
                    risk = float(rule.risk_score)
                    if risk > max_risk:
                        max_risk = risk
                        primary_class = rule.category
                    threats.append({
                        "type": rule.category,
                        "rule_name": rule.name,
                        "pattern_matched": rule.pattern,
                        "risk_score": risk,
                        "description": rule.description or f"Matched configurable threat rule '{rule.name}'.",
                    })
            except re.error as exc:
                logger.warning("Invalid regex in ThreatRule id=%s: %s", rule.id, exc)

        is_threat = len(threats) > 0
        return is_threat, max_risk, threats, primary_class

    @staticmethod
    def scan_prompt(prompt: str, organization=None) -> tuple:
        """
        Scans a prompt for threats using Best-First Search (BFS) prioritization.
        Splits prompt into segments, evaluates suspicion heuristics, prioritizes using a min-heap,
        and terminates early if a critical threat is found.
        
        Returns: (is_threat: bool, details: dict)
        """
        if not prompt:
            return False, {"risk_score": 0.0, "classification": "clean", "threats": [], "status": "clean"}

        # Segment prompt (by sentences or newlines)
        # Using sentence-like termination or newlines to break into logical chunks
        raw_segments = re.split(r'\n+|\.\s+', prompt)
        segments = [s.strip() for s in raw_segments if s.strip()]

        if not segments:
            # Fallback to scanning the whole prompt as one segment if splitting results in empty list
            segments = [prompt.strip()]

        # Heap items: (-heuristic_score, segment_index, segment_text)
        pq = []
        for idx, seg in enumerate(segments):
            h_score = ThreatDetectionService.calculate_suspicion_heuristic(seg)
            # Store negative heuristic score to pop highest score first
            heapq.heappush(pq, (-h_score, idx, seg))

        max_risk_score = 0.0
        all_threats = []
        final_classification = "clean"
        segments_checked = 0

        while pq:
            neg_h, idx, seg = heapq.heappop(pq)
            segments_checked += 1

            # Run full regex checks on the selected segment
            seg_threat_found, seg_risk, seg_threats, seg_class = ThreatDetectionService.scan_segment_details(
                seg, organization=organization
            )

            if seg_risk > max_risk_score:
                max_risk_score = seg_risk
                final_classification = seg_class

            all_threats.extend(seg_threats)

            # Early stopping: if we hit a high-risk threat (e.g. >= 75.0), stop search (Prioritization logic)
            if max_risk_score >= 75.0:
                break

        is_threat = max_risk_score >= 50.0 # Threshold for marking as threat
        return is_threat, {
            "risk_score": max_risk_score,
            "classification": final_classification,
            "threats": all_threats,
            "count": len(all_threats),
            "segments_scanned": segments_checked,
            "total_segments": len(segments),
            "status": "flagged" if is_threat else "clean"
        }
