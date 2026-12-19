from django.db import models
from organizations.models import Organization
from .encryption import decrypt_api_key, encrypt_api_key


class Application(models.Model):
    PROVIDER_CHOICES = (
        ('openai', 'OpenAI'),
        ('gemini', 'Gemini'),
        ('claude', 'Claude'),
        ('nvidia', 'NVIDIA'),
    )

    name = models.CharField(max_length=255)
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name='applications'
    )
    provider = models.CharField(max_length=20, choices=PROVIDER_CHOICES)
    model_name = models.CharField(max_length=100)
    encrypted_api_key = models.TextField(blank=True, default='')
    key_rotation_required = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.name} ({self.provider} - {self.model_name})"

    @property
    def api_key(self):
        """Decrypt and return the API key using Fernet authenticated encryption."""
        return decrypt_api_key(self.encrypted_api_key)

    @api_key.setter
    def api_key(self, value):
        """Encrypt and store the API key using Fernet authenticated encryption."""
        if not value:
            self.encrypted_api_key = ""
        else:
            self.encrypted_api_key = encrypt_api_key(value)
        self.key_rotation_required = False
