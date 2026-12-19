import logging

logger = logging.getLogger(__name__)

class ForwardChainingRuleEngine:
    def __init__(self, initial_facts):
        """
        Initializes the forward chaining rule engine with a set of facts.
        """
        self.facts = dict(initial_facts)
        self.fired_rules = []
        self.trace = []

    def get_rules(self):
        """
        Defines the rules list.
        Each rule contains:
        - id: unique string identifier
        - condition: lambda function of facts returning bool
        - consequence: function modifying facts and returning a description string
        """
        return [
            {
                "id": "Rule 1",
                "condition": lambda f: f.get("user_authenticated") and f.get("org_active"),
                "consequence": lambda f: f.update({"status": "processing_allowed"}) or "Authorized user & active organization confirmed. Continuing processing."
            },
            {
                "id": "Rule 4",
                "condition": lambda f: f.get("threat_score", 0.0) >= 50.0 and "action" not in f,
                "consequence": lambda f: f.update({"action": "block_request", "reason": "Blocked: Threat detected in input prompt."}) or "High threat score detected. Blocking request."
            },
            {
                "id": "Rule 5",
                "condition": lambda f: f.get("policy_status") == "violated" and "action" not in f,
                "consequence": lambda f: f.update({"action": "reject_request", "reason": f.get("policy_reason", "Blocked by Policy Engine")}) or f"Policy violation detected. Rejecting request: {f.get('policy_reason')}."
            },
            {
                "id": "Rule 6",
                "condition": lambda f: not f.get("quota_available") and "action" not in f,
                "consequence": lambda f: f.update({"action": "reject_request", "reason": "API quota exceeded for today."}) or "API quota exceeded. Rejecting request."
            },
            {
                "id": "Rule 2",
                "condition": lambda f: f.get("status") == "processing_allowed" and f.get("memory_match") and f.get("similarity_score", 0.0) >= f.get("similarity_threshold", 0.90) and "action" not in f,
                "consequence": lambda f: f.update({"action": "return_cached_response"}) or f"Enterprise Memory contains verified response with high similarity ({f.get('similarity_score') * 100:.1f}%). Returning cached response."
            },
            {
                "id": "Rule 3",
                "condition": lambda f: f.get("status") == "processing_allowed" and (not f.get("memory_match") or f.get("similarity_score", 0.0) < f.get("similarity_threshold", 0.90)) and "action" not in f,
                "consequence": lambda f: f.update({"action": "forward_to_llm"}) or "No matching/high-similarity cached response in Enterprise Memory. Forwarding prompt to LLM."
            },
            {
                "id": "Rule 7",
                "condition": lambda f: f.get("action") == "forward_to_llm" and f.get("llm_response_valid") and "memory_action" not in f,
                "consequence": lambda f: f.update({"memory_action": "store_in_memory"}) or "LLM response is valid and safe. Storing prompt and response in Enterprise Memory for caching."
            }
        ]

    def run(self):
        """
        Executes the Forward Chaining match-resolve-act loop.
        Applies rules sequentially until no new rules can fire (quiescence).
        """
        rules = self.get_rules()
        changed = True

        while changed:
            changed = False
            for rule in rules:
                rule_id = rule["id"]
                # A rule can only fire once to avoid infinite loops
                if rule_id not in self.fired_rules:
                    if rule["condition"](self.facts):
                        description = rule["consequence"](self.facts)
                        self.fired_rules.append(rule_id)
                        self.trace.append({
                            "rule": rule_id,
                            "description": description,
                            "facts_after": dict(self.facts)
                        })
                        # Chaining: a fact was updated, restart rule evaluation loop
                        changed = True
                        break

        return self.facts, self.fired_rules, self.trace
