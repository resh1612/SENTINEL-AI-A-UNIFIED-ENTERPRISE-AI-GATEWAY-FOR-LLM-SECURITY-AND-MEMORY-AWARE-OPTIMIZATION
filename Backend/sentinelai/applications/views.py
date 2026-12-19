from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from accounts.permissions import IsManager
from .models import Application
from .serializers import ApplicationSerializer

class ApplicationViewSet(viewsets.ModelViewSet):
    serializer_class = ApplicationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return Application.objects.all()
        if user.organization:
            return Application.objects.filter(organization=user.organization)
        return Application.objects.none()

    def get_permissions(self):
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            self.permission_classes = [IsAuthenticated, IsManager]
        return super().get_permissions()
