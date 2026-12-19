from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from organizations.models import Organization
from applications.models import Application
from ai_gateway.models import RequestLog

User = get_user_model()

class DashboardTests(APITestCase):
    def setUp(self):
        self.org1 = Organization.objects.create(name="Org 1")
        self.org2 = Organization.objects.create(name="Org 2")

        self.user1 = User.objects.create_user(
            email="user1@org1.com",
            password="SecurePassword123!",
            organization=self.org1,
            role="manager"
        )
        self.user2 = User.objects.create_user(
            email="user2@org2.com",
            password="SecurePassword123!",
            organization=self.org2,
            role="manager"
        )

        self.app1 = Application.objects.create(
            name="Org 1 App",
            organization=self.org1,
            provider="openai",
            model_name="gpt-4"
        )
        self.app2 = Application.objects.create(
            name="Org 2 App",
            organization=self.org2,
            provider="gemini",
            model_name="gemini-1.5-pro"
        )

        # Logs for Org 1
        RequestLog.objects.create(
            user=self.user1,
            organization=self.org1,
            application=self.app1,
            prompt="Safe prompt",
            response="Hello",
            provider="openai",
            model_name="gpt-4",
            action_taken="allowed",
            risk_score=10.0
        )
        RequestLog.objects.create(
            user=self.user1,
            organization=self.org1,
            application=self.app1,
            prompt="Bad prompt",
            response="Blocked",
            provider="openai",
            model_name="gpt-4",
            action_taken="blocked_threat",
            risk_score=90.0,
            threat_detected=True,
            threat_details={"classification": "SQL_INJECTION"}
        )

        # Logs for Org 2
        RequestLog.objects.create(
            user=self.user2,
            organization=self.org2,
            application=self.app2,
            prompt="Org 2 prompt",
            response="Hello 2",
            provider="gemini",
            model_name="gemini-1.5-pro",
            action_taken="allowed",
            risk_score=5.0
        )

        self.analytics_url = reverse('dashboard_analytics')

    def test_dashboard_analytics_org1(self):
        self.client.force_authenticate(user=self.user1)
        response = self.client.get(self.analytics_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.assertEqual(response.data["total_requests"], 2)
        self.assertEqual(response.data["safe_requests"], 1)
        self.assertEqual(response.data["blocked_requests"], 1)
        self.assertEqual(response.data["high_risk_prompts"], 1)
        self.assertEqual(response.data["threat_categories"]["SQL_INJECTION"], 1)
        self.assertEqual(response.data["top_users"][0]["email"], self.user1.email)
        self.assertEqual(response.data["model_usage"][0]["provider"], "openai")

    def test_dashboard_analytics_org2(self):
        self.client.force_authenticate(user=self.user2)
        response = self.client.get(self.analytics_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.assertEqual(response.data["total_requests"], 1)
        self.assertEqual(response.data["safe_requests"], 1)
        self.assertEqual(response.data["blocked_requests"], 0)
        self.assertEqual(response.data["high_risk_prompts"], 0)
