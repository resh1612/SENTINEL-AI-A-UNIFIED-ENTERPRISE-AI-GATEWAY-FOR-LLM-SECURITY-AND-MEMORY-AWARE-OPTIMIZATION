from unittest.mock import patch
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from django.contrib.auth import get_user_model
from organizations.models import Organization
from applications.models import Application
from user_portal.models import ChatSession, ChatMessage, SavedResponse, Document

User = get_user_model()

class UserPortalTests(APITestCase):
    def setUp(self):
        # Create Org and User
        self.org = Organization.objects.create(
            name="Test Org",
            settings={
                "threat_detection_enabled": True,
                "response_validation_enabled": True,
                "memory_caching_enabled": True,
                "memory_similarity_threshold": 0.85
            }
        )
        self.user = User.objects.create_user(
            email="testuser@testorg.com",
            password="testpassword123",
            first_name="Test",
            last_name="User",
            role="user",
            organization=self.org
        )
        
        # Create a registered Application
        self.app = Application.objects.create(
            organization=self.org,
            name="Test Model App",
            provider="openai",
            model_name="gpt-4",
            api_key="mock_test_key_12345"
        )
        
        # Authenticate User
        self.client.login(email="testuser@testorg.com", password="testpassword123")
        # For JWT, we'll fetch tokens if required, or simply use force_authenticate
        self.client.force_authenticate(user=self.user)

    def test_chat_session_lifecycle(self):
        # Create a session
        url = reverse('chat-list')
        data = {'assistant': 'general', 'title': 'New Chat'}
        response = self.client.post(url, data)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        session_id = response.data['id']
        self.assertEqual(response.data['title'], 'New Chat')

        # List sessions
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)

        # Update title
        detail_url = reverse('chat-detail', args=[session_id])
        response = self.client.patch(detail_url, {'title': 'Updated Title'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['title'], 'Updated Title')

        # Delete session
        response = self.client.delete(detail_url)
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(ChatSession.objects.filter(id=session_id).count(), 0)

    def test_finance_assistant_out_of_domain_block(self):
        # Create a finance chat session
        session = ChatSession.objects.create(user=self.user, assistant='finance', title='Finance chat')
        
        # Send programming message (should trigger domain block)
        url = reverse('chat-send-message', args=[session.id])
        data = {
            'application_id': self.app.id,
            'prompt': 'Write a Python class to handle binary tree sorting and node deletion.'
        }
        
        response = self.client.post(url, data)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("reason", response.data)
        self.assertIn("Technical Assistant", response.data['reason']) # Suggested helper

        # Verify message was logged as blocked in chat history
        messages = ChatMessage.objects.filter(session=session)
        self.assertEqual(messages.count(), 2)
        self.assertEqual(messages[0].sender, 'user')
        self.assertTrue(messages[1].text.startswith("⚠️ BLOCKED:"))

    @patch('ai_gateway.llm_client.LLMClient.call_llm', return_value="Q3 Invoice Summary: Total $12,500.00.")
    def test_finance_assistant_allowed_query(self, mock_call_llm):
        # Create a finance session
        session = ChatSession.objects.create(user=self.user, assistant='finance', title='Finance chat')
        
        # Send allowed budget question
        url = reverse('chat-send-message', args=[session.id])
        data = {
            'application_id': self.app.id,
            'prompt': 'Generate a Q3 invoice summary statement for accounting.'
        }
        
        response = self.client.post(url, data)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("response", response.data)
        self.assertEqual(response.data["response"], "Q3 Invoice Summary: Total $12,500.00.")
        mock_call_llm.assert_called_once()
        
        # Verify saved messages
        messages = ChatMessage.objects.filter(session=session)
        self.assertEqual(messages.count(), 2)
        self.assertEqual(messages[0].sender, 'user')
        self.assertEqual(messages[1].sender, 'ai')
        self.assertFalse(messages[1].text.startswith("⚠️ BLOCKED:"))

    def test_saved_responses_bookmarks(self):
        # Create bookmark
        url = reverse('saved-response-list')
        data = {
            'prompt': 'Test Prompt',
            'response': 'Test Response'
        }
        response = self.client.post(url, data)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        bookmark_id = response.data['id']

        # Get list
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)

        # Delete bookmark
        detail_url = reverse('saved-response-detail', args=[bookmark_id])
        response = self.client.delete(detail_url)
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(SavedResponse.objects.filter(id=bookmark_id).count(), 0)

    def test_documents_generator_and_retrieval(self):
        # Create generated document
        url = reverse('document-list')
        data = {
            'title': 'Leave Policy Doc',
            'content': 'Draft guidelines for vacations.',
            'doc_type': 'generated',
            'template_type': 'policy'
        }
        response = self.client.post(url, data)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        doc_id = response.data['id']

        # Verify retrieval
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]['title'], 'Leave Policy Doc')

    def test_portal_summary_view(self):
        # Access summary endpoint
        url = reverse('portal-summary')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("total_requests", response.data)
        self.assertIn("tokens_used", response.data)
        self.assertIn("cost_saved", response.data)
