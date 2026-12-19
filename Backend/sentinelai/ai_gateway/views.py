from rest_framework import status, viewsets, mixins
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from .serializers import GatewayPromptSerializer, RequestLogSerializer
from .services import GatewayService
from .models import RequestLog

class AIGatewayView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = GatewayPromptSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        application = serializer.validated_data['application']
        prompt = serializer.validated_data['prompt']
        assistant = serializer.validated_data.get('assistant', 'general')
        payload, status_code = GatewayService.process_prompt(
            user=request.user,
            application=application,
            prompt=prompt,
            assistant=assistant,
        )
        return Response(payload, status=status_code)

from accounts.permissions import IsManager

class AuditLogViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = RequestLogSerializer
    permission_classes = [IsAuthenticated, IsManager]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            queryset = RequestLog.objects.all()
        elif user.organization:
            queryset = RequestLog.objects.filter(organization=user.organization)
        else:
            queryset = RequestLog.objects.none()

        # Query param filtering
        user_id = self.request.query_params.get('user_id')
        if user_id:
            queryset = queryset.filter(user_id=user_id)

        action_taken = self.request.query_params.get('action_taken')
        if action_taken:
            queryset = queryset.filter(action_taken=action_taken)

        min_risk = self.request.query_params.get('min_risk_score')
        if min_risk:
            try:
                queryset = queryset.filter(risk_score__gte=float(min_risk))
            except ValueError:
                pass

        start_date = self.request.query_params.get('start_date')
        if start_date:
            queryset = queryset.filter(created_at__date__gte=start_date)

        end_date = self.request.query_params.get('end_date')
        if end_date:
            queryset = queryset.filter(created_at__date__lte=end_date)

        return queryset.order_by('-created_at')


from .models import EnterpriseMemory
from .serializers import EnterpriseMemorySerializer

class EnterpriseMemoryViewSet(viewsets.ModelViewSet):
    serializer_class = EnterpriseMemorySerializer
    permission_classes = [IsAuthenticated, IsManager]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            queryset = EnterpriseMemory.objects.all()
        elif user.organization:
            queryset = EnterpriseMemory.objects.filter(organization=user.organization)
        else:
            queryset = EnterpriseMemory.objects.none()

        search = self.request.query_params.get('search')
        if search:
            queryset = queryset.filter(prompt__icontains=search)

        return queryset.order_by('-usage_count', '-created_at')

    def perform_create(self, serializer):
        prompt = serializer.validated_data.get('prompt', '')
        response = serializer.validated_data.get('response', '')
        
        from .memory_service import EnterpriseMemoryService
        prompt_tokens = EnterpriseMemoryService.estimate_tokens(prompt)
        response_tokens = EnterpriseMemoryService.estimate_tokens(response)
        total_tokens = prompt_tokens + response_tokens
        
        app = serializer.validated_data.get('application', None)
        provider = app.provider if app else ""
        model_name = app.model_name if app else ""
        estimated_cost = EnterpriseMemoryService.estimate_cost(provider or "unknown", model_name or "unknown", prompt_tokens, response_tokens)
        embedding = EnterpriseMemoryService.generate_embedding(prompt)
        embedding_model = EnterpriseMemoryService.EMBEDDING_MODEL_NAME if embedding is not None else ""

        extra_kwargs = dict(
            created_by=self.request.user,
            tokens_used=total_tokens,
            estimated_cost=estimated_cost,
            provider=provider,
            model_name=model_name,
            embedding=embedding,
            embedding_model=embedding_model,
        )

        if self.request.user.is_superuser:
            from organizations.models import Organization
            org_id = self.request.data.get('organization')
            if org_id:
                serializer.save(organization_id=org_id, **extra_kwargs)
            else:
                org = self.request.user.organization or Organization.objects.first()
                serializer.save(organization=org, **extra_kwargs)
        else:
            serializer.save(organization=self.request.user.organization, **extra_kwargs)

    def perform_update(self, serializer):
        instance = serializer.save()
        from .memory_service import EnterpriseMemoryService
        prompt_tokens = EnterpriseMemoryService.estimate_tokens(instance.prompt)
        response_tokens = EnterpriseMemoryService.estimate_tokens(instance.response)
        instance.tokens_used = prompt_tokens + response_tokens
        
        app = instance.application
        provider = app.provider if app else "unknown"
        model_name = app.model_name if app else "unknown"
        instance.estimated_cost = EnterpriseMemoryService.estimate_cost(provider, model_name, prompt_tokens, response_tokens)
        embedding = EnterpriseMemoryService.generate_embedding(instance.prompt)
        if embedding is not None:
            instance.embedding = embedding
            instance.embedding_model = EnterpriseMemoryService.EMBEDDING_MODEL_NAME
        instance.save()


from django.db.models import Q
from accounts.permissions import IsAdmin
from .models import ThreatRule
from .serializers import ThreatRuleSerializer


class ThreatRuleViewSet(viewsets.ModelViewSet):
    serializer_class = ThreatRuleSerializer
    permission_classes = [IsAuthenticated, IsAdmin]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return ThreatRule.objects.all()
        if user.organization:
            return ThreatRule.objects.filter(Q(organization__isnull=True) | Q(organization=user.organization))
        return ThreatRule.objects.filter(organization__isnull=True)

    def perform_create(self, serializer):
        user = self.request.user
        if user.is_superuser:
            serializer.save()
        else:
            serializer.save(organization=user.organization)

    def perform_update(self, serializer):
        from rest_framework.exceptions import PermissionDenied
        instance = self.get_object()
        if not self.request.user.is_superuser and instance.organization != self.request.user.organization:
            raise PermissionDenied("Only superusers may modify global or other organizations' threat rules.")
        serializer.save()

    def perform_destroy(self, instance):
        from rest_framework.exceptions import PermissionDenied
        if not self.request.user.is_superuser and instance.organization != self.request.user.organization:
            raise PermissionDenied("Only superusers may delete global or other organizations' threat rules.")
        instance.delete()

