import difflib
import logging
import re
from datetime import timedelta

import numpy as np
from django.db.models import Q
from django.utils import timezone

from .models import EnterpriseMemory
from .policy_engine import PolicyEngineService

logger = logging.getLogger(__name__)


class EnterpriseMemoryService:
    EMBEDDING_MODEL_NAME = "BAAI/bge-small-en-v1.5"
    _embedder = None
    _embedder_failed = False

    @classmethod
    def _get_embedder(cls):
        """Lazily initialize the local ONNX embedding model; return None if unavailable."""
        if cls._embedder_failed:
            return None
        if cls._embedder is None:
            try:
                from fastembed import TextEmbedding

                cls._embedder = TextEmbedding(model_name=cls.EMBEDDING_MODEL_NAME)
            except Exception as exc:
                logger.warning("Local embedding model unavailable (%s); falling back to lexical similarity.", exc)
                cls._embedder_failed = True
                return None
        return cls._embedder

    @classmethod
    def generate_embedding(cls, text):
        """Generate a normalized embedding vector as a list of floats, or None on fallback."""
        if not text or not text.strip():
            return None
        embedder = cls._get_embedder()
        if embedder is None:
            return None
        try:
            vectors = list(embedder.embed([text.strip()]))
            if not vectors:
                return None
            return [float(x) for x in vectors[0]]
        except Exception as exc:
            logger.warning("Embedding generation failed (%s); using lexical fallback.", exc)
            return None

    @staticmethod
    def cosine_similarity(vec1, vec2):
        """Compute cosine similarity in [0.0, 1.0] between two numeric vectors."""
        if not vec1 or not vec2 or len(vec1) != len(vec2):
            return 0.0
        a = np.asarray(vec1, dtype=np.float32)
        b = np.asarray(vec2, dtype=np.float32)
        denom = float(np.linalg.norm(a) * np.linalg.norm(b))
        if denom == 0.0:
            return 0.0
        sim = float(np.dot(a, b) / denom)
        return max(0.0, min(1.0, sim))

    @staticmethod
    def preprocess_text(text):
        """Clean and tokenize text for similarity comparison."""
        if not text:
            return ""
        text = text.lower().strip()
        text = re.sub(r'[^\w\s]', '', text)
        return text

    @staticmethod
    def get_words(text):
        """Tokenize text into a set of words."""
        cleaned = EnterpriseMemoryService.preprocess_text(text)
        return set(cleaned.split())

    @staticmethod
    def estimate_tokens(text):
        """
        Estimate token usage:
        - Safe character-to-token count fallback: ~4 characters per token
        - Word count fallback: ~1.33 tokens per word
        """
        if not text:
            return 0
        char_tokens = max(1, len(text) // 4)
        word_tokens = max(1, int(len(text.split()) * 1.33))
        return int((char_tokens + word_tokens) / 2)

    @staticmethod
    def estimate_cost(provider, model_name, prompt_tokens, response_tokens):
        """Calculate estimated cost based on standard model rates per 1,000 tokens."""
        provider = (provider or "").lower().strip()
        model_name = (model_name or "").lower().strip()

        rates = {
            'openai': {
                'gpt-4': (0.03, 0.06),
                'gpt-4o': (0.005, 0.015),
                'gpt-3.5-turbo': (0.0015, 0.002),
            },
            'gemini': {
                'gemini-1.5-pro': (0.007, 0.021),
                'gemini-1.5-flash': (0.000375, 0.001125),
                'gemini-1.0-pro': (0.0005, 0.0015),
            },
            'claude': {
                'claude-3-opus': (0.015, 0.075),
                'claude-3-sonnet': (0.003, 0.015),
                'claude-3-haiku': (0.00025, 0.00125),
            },
        }

        input_rate, output_rate = 0.01, 0.03

        if provider in rates:
            prov_rates = rates[provider]
            matched = False
            for k, v in prov_rates.items():
                if k in model_name:
                    input_rate, output_rate = v
                    matched = True
                    break
            if not matched and '*' in prov_rates:
                input_rate, output_rate = prov_rates['*']

        cost = ((prompt_tokens / 1000.0) * input_rate) + ((response_tokens / 1000.0) * output_rate)
        return round(cost, 6)

    @staticmethod
    def calculate_similarity(prompt1, prompt2):
        """
        Compute a hybrid lexical similarity score [0.0 to 1.0]:
        1. SequenceMatcher ratio (matches phrasing/ordering and edit distance).
        2. Jaccard word set similarity (matches keywords regardless of order).
        """
        p1_clean = EnterpriseMemoryService.preprocess_text(prompt1)
        p2_clean = EnterpriseMemoryService.preprocess_text(prompt2)

        if not p1_clean or not p2_clean:
            return 0.0

        if p1_clean == p2_clean:
            return 1.0

        if len(p1_clean) > 100 and len(p2_clean) > 100:
            prefix_ratio = difflib.SequenceMatcher(None, p1_clean[:100], p2_clean[:100]).ratio()
            if prefix_ratio < 0.70:
                return 0.0

        seq_ratio = difflib.SequenceMatcher(None, p1_clean, p2_clean).ratio()
        w1 = EnterpriseMemoryService.get_words(prompt1)
        w2 = EnterpriseMemoryService.get_words(prompt2)
        intersection = w1.intersection(w2)
        union = w1.union(w2)
        jaccard = len(intersection) / len(union) if union else 0.0

        return (0.5 * seq_ratio) + (0.5 * jaccard)

    @classmethod
    def find_similar_verified_prompt(cls, organization, prompt, assistant='general', threshold=0.85, application=None):
        """
        Search for a semantically similar, non-expired, verified prompt in the organization's memory cache.
        Uses embedding cosine similarity when embeddings are available, with safe lexical fallback.
        Re-validates candidate responses against current organization policies.
        """
        if not organization:
            return None, 0.0

        now = timezone.now()
        candidates = EnterpriseMemory.objects.filter(
            organization=organization,
            is_verified=True,
            assistant=assistant,
        ).filter(Q(expires_at__isnull=True) | Q(expires_at__gt=now))

        if application is not None:
            candidates = candidates.filter(
                (Q(provider='') | Q(provider=application.provider))
                & (Q(model_name='') | Q(model_name=application.model_name))
            )

        query_embedding = cls.generate_embedding(prompt)
        best_match = None
        best_score = 0.0

        for candidate in candidates:
            if query_embedding is not None and candidate.embedding:
                score = cls.cosine_similarity(query_embedding, candidate.embedding)
            else:
                score = cls.calculate_similarity(prompt, candidate.prompt)

            if score >= threshold and score > best_score:
                # Re-validate cached response against current active organization policies
                if organization:
                    violated, _reason, _policy_name = PolicyEngineService.evaluate_prompt(
                        candidate.response, organization
                    )
                    if violated:
                        continue
                best_score = score
                best_match = candidate

        return best_match, best_score

    @classmethod
    def save_to_memory(cls, organization, application, prompt, response, assistant='general', user=None):
        """Create a new EnterpriseMemory record with embedding, token/cost estimates, and optional TTL."""
        prompt_tokens = cls.estimate_tokens(prompt)
        response_tokens = cls.estimate_tokens(response)
        total_tokens = prompt_tokens + response_tokens

        provider = application.provider if application else ""
        model_name = application.model_name if application else ""
        estimated_cost = cls.estimate_cost(provider or "unknown", model_name or "unknown", prompt_tokens, response_tokens)

        embedding = cls.generate_embedding(prompt)
        embedding_model = cls.EMBEDDING_MODEL_NAME if embedding is not None else ""

        expires_at = None
        if organization and isinstance(organization.settings, dict):
            ttl_days = organization.settings.get("memory_ttl_days")
            if isinstance(ttl_days, (int, float)) and ttl_days > 0:
                expires_at = timezone.now() + timedelta(days=ttl_days)

        memory = EnterpriseMemory.objects.create(
            organization=organization,
            application=application,
            prompt=prompt,
            response=response,
            is_verified=True,
            assistant=assistant,
            embedding=embedding,
            embedding_model=embedding_model,
            provider=provider,
            model_name=model_name,
            expires_at=expires_at,
            tokens_used=total_tokens,
            estimated_cost=estimated_cost,
            created_by=user,
        )
        return memory
