import base64
from cryptography.fernet import Fernet
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from organizations.models import Organization
from .encryption import (
    APIKeyDecryptionError,
    InvalidEncryptionKeyError,
    LegacyAPIKeyError,
    MissingEncryptionKeyError,
)
from .models import Application
from .serializers import ApplicationSerializer

User = get_user_model()

class ApplicationsTests(APITestCase):
    def setUp(self):
        self.org1 = Organization.objects.create(name="Org 1")
        self.org2 = Organization.objects.create(name="Org 2")

        self.admin1 = User.objects.create_user(
            email="admin@org1.com",
            password="SecurePassword123!",
            role="admin",
            organization=self.org1
        )

        self.manager1 = User.objects.create_user(
            email="manager@org1.com",
            password="SecurePassword123!",
            role="manager",
            organization=self.org1
        )

        self.user1 = User.objects.create_user(
            email="user@org1.com",
            password="SecurePassword123!",
            role="user",
            organization=self.org1
        )

        self.manager2 = User.objects.create_user(
            email="manager@org2.com",
            password="SecurePassword123!",
            role="manager",
            organization=self.org2
        )

        self.app1 = Application.objects.create(
            name="OpenAI Chatbot",
            organization=self.org1,
            provider="openai",
            model_name="gpt-4",
            api_key="sk-livekey123456789"
        )

        self.app2 = Application.objects.create(
            name="Gemini Assistant",
            organization=self.org2,
            provider="gemini",
            model_name="gemini-1.5-pro",
            api_key="geminisecretkey987654"
        )

    def test_list_applications_shows_only_own_organization(self):
        self.client.force_authenticate(user=self.user1)
        response = self.client.get(reverse('application-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]['name'], self.app1.name)

    def test_retrieve_other_org_application_fails(self):
        self.client.force_authenticate(user=self.user1)
        url = reverse('application-detail', args=[self.app2.id])
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_api_key_is_masked_in_read_calls(self):
        self.client.force_authenticate(user=self.user1)
        url = reverse('application-detail', args=[self.app1.id])
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn('api_key', response.data)
        self.assertEqual(response.data['masked_api_key'], "sk-l...6789")

    def test_create_application_by_manager(self):
        self.client.force_authenticate(user=self.manager1)
        create_data = {
            "name": "Claude Assistant",
            "organization": self.org1.id,
            "provider": "claude",
            "model_name": "claude-3-opus",
            "api_key": "claudekey54321"
        }
        response = self.client.post(reverse('application-list'), create_data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['name'], "Claude Assistant")

        new_app = Application.objects.get(id=response.data['id'])
        self.assertEqual(new_app.api_key, "claudekey54321")

    def test_create_application_by_regular_user_fails(self):
        self.client.force_authenticate(user=self.user1)
        create_data = {
            "name": "Claude Assistant",
            "organization": self.org1.id,
            "provider": "claude",
            "model_name": "claude-3-opus",
            "api_key": "claudekey54321"
        }
        response = self.client.post(reverse('application-list'), create_data, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_create_application_for_other_org_fails(self):
        self.client.force_authenticate(user=self.manager1)
        create_data = {
            "name": "Fraud App",
            "organization": self.org2.id,
            "provider": "openai",
            "model_name": "gpt-4",
            "api_key": "key"
        }
        response = self.client.post(reverse('application-list'), create_data, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_api_key_encrypted_at_rest_with_fernet(self):
        plaintext = "sk-super-secret-fernet-key-987654"
        app = Application.objects.create(
            name="Fernet Encrypted App",
            organization=self.org1,
            provider="openai",
            model_name="gpt-4o",
            api_key=plaintext,
        )
        app.refresh_from_db()
        self.assertTrue(app.encrypted_api_key.startswith("fernet:v1:"))
        self.assertNotIn(plaintext, app.encrypted_api_key)
        self.assertNotEqual(
            app.encrypted_api_key,
            base64.b64encode(plaintext.encode("utf-8")).decode("utf-8"),
        )
        self.assertEqual(app.api_key, plaintext)
        self.assertFalse(app.key_rotation_required)

    def test_missing_encryption_key_fails_closed(self):
        with override_settings(FERNET_ENCRYPTION_KEY=""):
            with self.assertRaises(MissingEncryptionKeyError):
                Application.objects.create(
                    name="No Key App",
                    organization=self.org1,
                    provider="openai",
                    model_name="gpt-4",
                    api_key="sk-should-fail",
                )

            self.app1.refresh_from_db()
            with self.assertRaises(MissingEncryptionKeyError):
                _ = self.app1.api_key

            serialized = ApplicationSerializer(self.app1).data
            self.assertEqual(serialized["masked_api_key"], "[DECRYPTION_UNAVAILABLE]")
            self.assertNotIn("api_key", serialized)
            self.assertNotIn("encrypted_api_key", serialized)

    def test_invalid_encryption_key_raises_error(self):
        with override_settings(FERNET_ENCRYPTION_KEY="invalid-not-fernet"):
            with self.assertRaises(InvalidEncryptionKeyError):
                Application.objects.create(
                    name="Bad Key App",
                    organization=self.org1,
                    provider="openai",
                    model_name="gpt-4",
                    api_key="sk-should-fail",
                )

            with self.assertRaises(InvalidEncryptionKeyError):
                _ = self.app1.api_key

    def test_wrong_encryption_key_fails_decryption_and_gateway_safely(self):
        other_key = Fernet.generate_key().decode("utf-8")
        with override_settings(FERNET_ENCRYPTION_KEY=other_key):
            with self.assertRaises(APIKeyDecryptionError):
                _ = self.app1.api_key

            self.client.force_authenticate(user=self.user1)
            detail_resp = self.client.get(reverse('application-detail', args=[self.app1.id]))
            self.assertEqual(detail_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(detail_resp.data["masked_api_key"], "[DECRYPTION_UNAVAILABLE]")
            self.assertNotIn("api_key", detail_resp.data)
            self.assertNotIn("encrypted_api_key", detail_resp.data)

            gw_resp = self.client.post(
                reverse('ai_gateway'),
                {"application": self.app1.id, "prompt": "Hello safe prompt."},
                format='json',
            )
            self.assertEqual(gw_resp.status_code, status.HTTP_500_INTERNAL_SERVER_ERROR)
            self.assertNotIn("sk-livekey", str(gw_resp.data))

    def test_api_key_masking_and_no_plaintext_exposure(self):
        short_app = Application.objects.create(
            name="Short Key App",
            organization=self.org1,
            provider="nvidia",
            model_name="nvidia-llama-3.1",
            api_key="short123",
        )
        empty_app = Application.objects.create(
            name="Empty Key App",
            organization=self.org1,
            provider="gemini",
            model_name="gemini-1.5-pro",
        )
        self.client.force_authenticate(user=self.user1)
        list_resp = self.client.get(reverse('application-list'))
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        by_id = {item["id"]: item for item in list_resp.data}

        self.assertEqual(by_id[self.app1.id]["masked_api_key"], "sk-l...6789")
        self.assertEqual(by_id[short_app.id]["masked_api_key"], "****")
        self.assertEqual(by_id[empty_app.id]["masked_api_key"], "")
        for item in list_resp.data:
            self.assertNotIn("api_key", item)
            self.assertNotIn("encrypted_api_key", item)

    def test_legacy_base64_record_fails_closed_until_explicit_migration(self):
        legacy_secret = "sk-legacy-base64-9999"
        legacy_b64 = base64.b64encode(legacy_secret.encode("utf-8")).decode("utf-8")
        legacy_app = Application.objects.create(
            name="Legacy App",
            organization=self.org1,
            provider="openai",
            model_name="gpt-4",
            encrypted_api_key=legacy_b64,
            key_rotation_required=True,
        )

        with self.assertRaises(LegacyAPIKeyError):
            _ = legacy_app.api_key

        serialized = ApplicationSerializer(legacy_app).data
        self.assertEqual(serialized["masked_api_key"], "[ROTATION_REQUIRED]")
        self.assertTrue(serialized["key_rotation_required"])

        # Dry run must not mutate DB
        call_command("migrate_legacy_api_keys")
        legacy_app.refresh_from_db()
        self.assertEqual(legacy_app.encrypted_api_key, legacy_b64)
        self.assertTrue(legacy_app.key_rotation_required)

        # Apply migration explicitly
        call_command("migrate_legacy_api_keys", apply=True)
        legacy_app.refresh_from_db()
        self.assertTrue(legacy_app.encrypted_api_key.startswith("fernet:v1:"))
        self.assertFalse(legacy_app.key_rotation_required)
        self.assertEqual(legacy_app.api_key, legacy_secret)

    def test_partial_update_with_blank_key_preserves_existing_key(self):
        self.client.force_authenticate(user=self.manager1)
        detail_url = reverse('application-detail', args=[self.app1.id])
        original_key = self.app1.api_key

        resp = self.client.patch(
            detail_url,
            {"name": "Renamed OpenAI Chatbot", "api_key": ""},
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.app1.refresh_from_db()
        self.assertEqual(self.app1.name, "Renamed OpenAI Chatbot")
        self.assertEqual(self.app1.api_key, original_key)
