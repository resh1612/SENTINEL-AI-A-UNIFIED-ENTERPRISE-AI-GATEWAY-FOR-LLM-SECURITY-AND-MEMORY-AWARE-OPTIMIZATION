from django.db import models
from django.contrib.auth import get_user_model
from organizations.models import Organization
from applications.models import Application

User = get_user_model()

class RequestLog(models.Model):
    ACTION_CHOICES = (
        ('allowed', 'Allowed'),
        ('blocked_threat', 'Blocked by Threat Detection'),
        ('blocked_policy', 'Blocked by Policy Engine'),
    )

    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='gateway_logs')
    organization = models.ForeignKey(Organization, on_delete=models.SET_NULL, null=True, related_name='gateway_logs')
    application = models.ForeignKey(Application, on_delete=models.SET_NULL, null=True, related_name='gateway_logs')
    prompt = models.TextField()
    response = models.TextField(blank=True, null=True)
    provider = models.CharField(max_length=50)
    model_name = models.CharField(max_length=100)

    threat_detected = models.BooleanField(default=False)
    threat_details = models.JSONField(default=dict, blank=True)
    response_valid = models.BooleanField(default=True)
    response_validation_details = models.JSONField(default=dict, blank=True)

    # Expanded audit log metrics
    risk_score = models.FloatField(default=0.0)
    confidence_score = models.FloatField(default=100.0)
    action_taken = models.CharField(max_length=20, choices=ACTION_CHOICES, default='allowed')

    # Enterprise Memory cache metrics
    response_source = models.CharField(
        max_length=10, 
        choices=(('llm', 'LLM'), ('memory', 'Memory')), 
        default='llm'
    )
    memory_hit = models.BooleanField(default=False)
    similarity_score = models.FloatField(default=0.0)
    tokens_used = models.IntegerField(default=0)
    estimated_cost = models.FloatField(default=0.0)
    cost_saved = models.FloatField(default=0.0)

    # Decision Engine metrics
    heuristic_score = models.FloatField(default=0.0)
    rules_executed_count = models.IntegerField(default=0)
    constraints_passed_count = models.IntegerField(default=0)
    constraints_failed_count = models.IntegerField(default=0)
    decision_metadata = models.JSONField(default=dict, blank=True)

    latency = models.FloatField(default=0.0, help_text="Response time in seconds")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Log #{self.id} [{self.action_taken.upper()}] - {self.provider} ({self.model_name})"


class EnterpriseMemory(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name='enterprise_memories')
    application = models.ForeignKey(Application, on_delete=models.SET_NULL, null=True, blank=True, related_name='enterprise_memories')
    prompt = models.TextField()
    response = models.TextField()
    is_verified = models.BooleanField(default=True)
    assistant = models.CharField(max_length=50, default='general', db_index=True)

    # Semantic embedding & cache compatibility/freshness fields
    embedding = models.JSONField(null=True, blank=True)
    embedding_model = models.CharField(max_length=100, blank=True, default='')
    provider = models.CharField(max_length=50, blank=True, default='')
    model_name = models.CharField(max_length=100, blank=True, default='')
    expires_at = models.DateTimeField(null=True, blank=True)
    
    # Usage metrics
    tokens_used = models.IntegerField(default=0, help_text="Tokens used for initial generation")
    estimated_cost = models.FloatField(default=0.0, help_text="Cost for initial generation")
    usage_count = models.IntegerField(default=0, help_text="Number of times this cache was reused")
    
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='created_memories')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Enterprise Memory"
        verbose_name_plural = "Enterprise Memories"
        ordering = ['-usage_count', '-created_at']

    def __str__(self):
        return f"Memory #{self.id} - {self.prompt[:30]}..."


class ThreatRule(models.Model):
    CATEGORY_CHOICES = (
        ('JAILBREAK', 'Jailbreak'),
        ('PROMPT_INJECTION', 'Prompt Injection'),
        ('MALICIOUS_INTENT', 'Malicious Intent'),
        ('SQL_INJECTION', 'SQL Injection'),
        ('SENSITIVE_REQUEST', 'Sensitive Request'),
        ('TOXICITY', 'Toxicity'),
        ('PII_LEAK', 'PII Leak'),
        ('HALLUCINATION', 'Hallucination'),
    )

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='threat_rules',
        help_text='Null for global rules; set for organization-specific rules.',
    )
    name = models.CharField(max_length=255)
    category = models.CharField(max_length=40, choices=CATEGORY_CHOICES, db_index=True)
    pattern = models.TextField(help_text='Regular expression pattern to match.')
    risk_score = models.FloatField(default=85.0)
    description = models.TextField(blank=True, default='')
    is_enabled = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-risk_score', 'name']

    def __str__(self):
        scope = self.organization.name if self.organization else 'Global'
        return f"[{scope}] {self.name} ({self.category})"

