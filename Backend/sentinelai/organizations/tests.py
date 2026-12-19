from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from .models import Organization, Policy

User = get_user_model()

class OrganizationsTests(APITestCase):
    def setUp(self):
        self.org1 = Organization.objects.create(name="Org 1", description="First organization")
        self.org2 = Organization.objects.create(name="Org 2", description="Second organization")

        self.admin_user = User.objects.create_user(
            email="admin@org1.com",
            password="SecurePassword123!",
            role="admin",
            organization=self.org1
        )

        self.standard_user = User.objects.create_user(
            email="user@org1.com",
            password="SecurePassword123!",
            role="user",
            organization=self.org1
        )

        self.other_admin = User.objects.create_user(
            email="admin@org2.com",
            password="SecurePassword123!",
            role="admin",
            organization=self.org2
        )

        self.superuser = User.objects.create_superuser(
            email="super@admin.com",
            password="SecurePassword123!"
        )

    def test_list_organizations_user_sees_only_own(self):
        self.client.force_authenticate(user=self.standard_user)
        response = self.client.get(reverse('organization-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]['name'], self.org1.name)

    def test_list_organizations_superuser_sees_all(self):
        self.client.force_authenticate(user=self.superuser)
        response = self.client.get(reverse('organization-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 2)

    def test_update_organization_by_own_admin(self):
        self.client.force_authenticate(user=self.admin_user)
        url = reverse('organization-detail', args=[self.org1.id])
        update_data = {"name": "Org 1 Updated", "description": "New description"}
        response = self.client.put(url, update_data, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['name'], "Org 1 Updated")

    def test_update_organization_by_non_admin_fails(self):
        self.client.force_authenticate(user=self.standard_user)
        url = reverse('organization-detail', args=[self.org1.id])
        update_data = {"name": "Org 1 Updated"}
        response = self.client.put(url, update_data, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_update_organization_by_other_admin_fails(self):
        self.client.force_authenticate(user=self.other_admin)
        url = reverse('organization-detail', args=[self.org1.id])
        update_data = {"name": "Org 1 Updated"}
        response = self.client.put(url, update_data, format='json')
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_assign_user_by_admin(self):
        unassigned_user = User.objects.create_user(
            email="new_joiner@example.com",
            password="SecurePassword123!"
        )
        self.client.force_authenticate(user=self.admin_user)
        url = reverse('organization-assign-user', args=[self.org1.id])
        response = self.client.post(url, {"user_email": "new_joiner@example.com"}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        unassigned_user.refresh_from_db()
        self.assertEqual(unassigned_user.organization, self.org1)

    def test_policy_crud_by_admin(self):
        self.client.force_authenticate(user=self.admin_user)
        policy_data = {
            "organization": self.org1.id,
            "name": "Block Secrets",
            "policy_type": "block_keywords",
            "config": {"keywords": ["secret", "password"]},
            "is_enabled": True
        }
        response = self.client.post(reverse('policy-list'), policy_data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['name'], "Block Secrets")

        response = self.client.get(reverse('policy-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)

    def test_policy_crud_by_other_org_admin_fails(self):
        self.client.force_authenticate(user=self.other_admin)
        policy_data = {
            "organization": self.org1.id,
            "name": "Block Secrets",
            "policy_type": "block_keywords",
            "config": {"keywords": ["secret", "password"]}
        }
        response = self.client.post(reverse('policy-list'), policy_data, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_policy_crud_by_standard_user_fails(self):
        self.client.force_authenticate(user=self.standard_user)
        policy_data = {
            "organization": self.org1.id,
            "name": "Block Secrets",
            "policy_type": "block_keywords"
        }
        response = self.client.post(reverse('policy-list'), policy_data, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
