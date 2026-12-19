import re
from organizations.models import Policy

class PolicyEngineService:
    @staticmethod
    def evaluate_prompt(prompt: str, organization) -> tuple:
        """
        Evaluates a prompt against all enabled policies of the organization.
        Returns: (is_violated: bool, reason: str, policy_name: str)
        """
        if not organization:
            return False, "", ""

        # Fetch enabled policies for this organization
        policies = Policy.objects.filter(organization=organization, is_enabled=True)

        for policy in policies:
            p_type = policy.policy_type
            config = policy.config or {}

            if p_type == 'block_keywords':
                keywords = config.get('keywords', [])
                for keyword in keywords:
                    if keyword.lower() in prompt.lower():
                        return True, f"Blocked keyword '{keyword}' found.", policy.name

            elif p_type == 'block_regex':
                patterns = config.get('patterns', [])
                if isinstance(patterns, str):
                    patterns = [patterns]
                for pattern in patterns:
                    try:
                        if re.search(pattern, prompt, re.IGNORECASE):
                            return True, f"Content matched blocked pattern.", policy.name
                    except re.error:
                        # Skip invalid regular expressions
                        continue

            elif p_type == 'max_length':
                limit = config.get('max_length', 0)
                if limit > 0 and len(prompt) > limit:
                    return True, f"Prompt length ({len(prompt)}) exceeds maximum limit of {limit} characters.", policy.name

            elif p_type == 'pii_shield':
                email_pattern = r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+"
                phone_pattern = r"\b\d{3}[-.]?\d{3}[-.]?\d{4}\b"

                if config.get('block_emails', True) and re.search(email_pattern, prompt):
                    return True, "Email address detected in text.", policy.name

                if config.get('block_phones', True) and re.search(phone_pattern, prompt):
                    return True, "Phone number detected in text.", policy.name

        return False, "", ""
