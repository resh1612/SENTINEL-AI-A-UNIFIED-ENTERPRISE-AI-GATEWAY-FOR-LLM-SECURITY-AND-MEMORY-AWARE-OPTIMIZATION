from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import OrganizationViewSet, PolicyViewSet

router = DefaultRouter()
router.register(r'policies', PolicyViewSet, basename='policy')
router.register(r'', OrganizationViewSet, basename='organization')

urlpatterns = [
    path('', include(router.urls)),
]
