from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import AIGatewayView, AuditLogViewSet, EnterpriseMemoryViewSet, ThreatRuleViewSet

router = DefaultRouter()
router.register('memory', EnterpriseMemoryViewSet, basename='enterprise_memory')
router.register('threat-rules', ThreatRuleViewSet, basename='threat_rule')

urlpatterns = [
    path('logs/', AuditLogViewSet.as_view({'get': 'list'}), name='audit_log_list'),
    path('logs/<int:pk>/', AuditLogViewSet.as_view({'get': 'retrieve'}), name='audit_log_detail'),
    path('', AIGatewayView.as_view(), name='ai_gateway'),
    path('', include(router.urls)),
]

