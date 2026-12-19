from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import ChatSessionViewSet, SavedResponseViewSet, DocumentViewSet, UserPortalSummaryView

router = DefaultRouter()
router.register('chats', ChatSessionViewSet, basename='chat')
router.register('saved-responses', SavedResponseViewSet, basename='saved-response')
router.register('documents', DocumentViewSet, basename='document')

urlpatterns = [
    path('summary/', UserPortalSummaryView.as_view(), name='portal-summary'),
    path('', include(router.urls)),
]
