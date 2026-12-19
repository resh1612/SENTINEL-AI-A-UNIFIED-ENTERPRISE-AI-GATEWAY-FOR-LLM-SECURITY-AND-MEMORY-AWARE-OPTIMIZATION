import logging

logger = logging.getLogger(__name__)

class HeuristicSearchService:
    @staticmethod
    def evaluate_request(prompt, threat_risk_score, has_policy_violation, cache_available, similarity_score, estimated_cost):
        """
        Informed (Heuristic) Search Decision Engine.
        Evaluates the incoming request and determines the most appropriate action
        based on safety, cost-effectiveness, and speed.

        Parameters:
        - prompt (str): The prompt text.
        - threat_risk_score (float): Score from 0.0 to 100.0.
        - has_policy_violation (bool): True if prompt violates active policy.
        - cache_available (bool): True if similar prompt is found in Enterprise Memory.
        - similarity_score (float): Score from 0.0 to 1.0.
        - estimated_cost (float): Estimated API cost in USD.

        Returns: (decision: str, score: float, details: dict)
        """
        # Define evaluation metrics for three actions: 'block', 'cache', 'llm'
        # Heuristic values are between 0.0 and 100.0

        details = {}

        # 1. Evaluate 'block' action
        # If the input is unsafe or violates policy, blocking is the correct safe action (score = 100.0).
        # Otherwise, blocking a clean request is bad (score = 0.0).
        if threat_risk_score >= 50.0 or has_policy_violation:
            score_block = 100.0
        else:
            score_block = 0.0
        
        details['block'] = {
            'safety': 100.0 if (threat_risk_score >= 50.0 or has_policy_violation) else 0.0,
            'cost': 100.0,  # Zero cost to block
            'speed': 100.0, # Instant return
            'total_score': score_block
        }

        # 2. Evaluate 'cache' action
        # If cache is available, safety is 100.0 (already validated and clean), cost is 100.0 ($0 saved),
        # speed is 100.0 (near-instant). The score scales with semantic similarity.
        if cache_available and similarity_score >= 0.85:
            score_cache = similarity_score * 100.0
        else:
            score_cache = 0.0

        details['cache'] = {
            'safety': 100.0 if (cache_available and similarity_score >= 0.85) else 0.0,
            'cost': 100.0,
            'speed': 100.0,
            'total_score': score_cache
        }

        # 3. Evaluate 'llm' action
        # Safety decreases with threat risk score. Cost effectiveness decreases with estimated cost.
        # Speed is slow (baseline of 20.0).
        # Heuristic Formula: 0.6 * Safety + 0.3 * Cost + 0.1 * Speed
        safety_llm = 100.0 - threat_risk_score
        
        # Assume max cost threshold for scaling is $0.10
        cost_llm = max(0.0, 100.0 * (1.0 - (estimated_cost / 0.10)))
        speed_llm = 20.0 # LLM latency penalty

        if threat_risk_score >= 50.0 or has_policy_violation:
            score_llm = 0.0 # Forbid LLM on unsafe input
        else:
            score_llm = (0.6 * safety_llm) + (0.3 * cost_llm) + (0.1 * speed_llm)

        details['llm'] = {
            'safety': safety_llm,
            'cost': cost_llm,
            'speed': speed_llm,
            'total_score': score_llm
        }

        # Select decision with highest heuristic score
        scores = {
            'block': score_block,
            'cache': score_cache,
            'llm': score_llm
        }

        decision = max(scores, key=scores.get)
        final_score = scores[decision]

        return decision, final_score, details
