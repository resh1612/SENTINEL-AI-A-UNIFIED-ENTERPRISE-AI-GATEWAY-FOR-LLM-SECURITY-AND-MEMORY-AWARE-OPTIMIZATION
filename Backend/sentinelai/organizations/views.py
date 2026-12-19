from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.contrib.auth import get_user_model

from accounts.permissions import IsOrganizationAdmin, IsManager
from .models import Organization, Policy
from .serializers import OrganizationSerializer, UserAssignmentSerializer, PolicySerializer

User = get_user_model()

class OrganizationViewSet(viewsets.ModelViewSet):
    queryset = Organization.objects.all()
    serializer_class = OrganizationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser or (user.role == 'admin' and not user.organization):
            return Organization.objects.all()
        if user.organization:
            return Organization.objects.filter(id=user.organization.id)
        return Organization.objects.none()

    def get_permissions(self):
        if self.action in ['update', 'partial_update', 'destroy']:
            self.permission_classes = [IsAuthenticated, IsOrganizationAdmin]
        return super().get_permissions()

    def perform_create(self, serializer):
        org = serializer.save()
        user = self.request.user
        if not user.organization and not user.is_superuser:
            user.organization = org
            user.role = 'admin'
            user.save()

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated, IsOrganizationAdmin])
    def assign_user(self, request, pk=None):
        org = self.get_object()
        serializer = UserAssignmentSerializer(data=request.data)
        if serializer.is_valid():
            email = serializer.validated_data['user_email']
            try:
                user_to_assign = User.objects.get(email=email)
                user_to_assign.organization = org
                user_to_assign.save()
                return Response({
                    "message": f"Successfully assigned user {email} to organization {org.name}."
                }, status=status.HTTP_200_OK)
            except User.DoesNotExist:
                return Response({"error": "User not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class PolicyViewSet(viewsets.ModelViewSet):
    serializer_class = PolicySerializer
    permission_classes = [IsAuthenticated, IsManager]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return Policy.objects.all()
        if user.organization:
            return Policy.objects.filter(organization=user.organization)
        return Policy.objects.none()
