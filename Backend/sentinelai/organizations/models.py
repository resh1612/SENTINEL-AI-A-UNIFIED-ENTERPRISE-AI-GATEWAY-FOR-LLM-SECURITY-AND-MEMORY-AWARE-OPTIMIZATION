from django.db import models

def default_org_settings():
    return {
        "threat_detection_enabled": True,
        "response_validation_enabled": True
    }

class Organization(models.Model):
    name = models.CharField(max_length=255, unique=True)
    description = models.TextField(blank=True, default='')
    settings = models.JSONField(default=default_org_settings, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

class Policy(models.Model):
    POLICY_TYPE_CHOICES = (
        ('block_keywords', 'Block Keywords'),
        ('block_regex', 'Block Regex'),
        ('max_length', 'Max Length'),
        ('pii_shield', 'PII Shield'),
    )

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name='policies'
    )
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default='')
    policy_type = models.CharField(max_length=50, choices=POLICY_TYPE_CHOICES)
    config = models.JSONField(default=dict, blank=True)
    is_enabled = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.name} ({self.policy_type}) - {self.organization.name}"
