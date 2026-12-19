import re
from rest_framework import serializers
from applications.models import Application
from .models import RequestLog, EnterpriseMemory, ThreatRule

class GatewayPromptSerializer(serializers.Serializer):
    application = serializers.PrimaryKeyRelatedField(queryset=Application.objects.all())
    prompt = serializers.CharField(min_length=1)
    assistant = serializers.CharField(default='general', required=False)

class RequestLogSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source='user.email', read_only=True)
    org_name = serializers.CharField(source='organization.name', read_only=True)
    app_name = serializers.CharField(source='application.name', read_only=True)

    class Meta:
        model = RequestLog
        fields = '__all__'


from .models import EnterpriseMemory

class EnterpriseMemorySerializer(serializers.ModelSerializer):
    created_by_email = serializers.EmailField(source='created_by.email', read_only=True)
    app_name = serializers.CharField(source='application.name', read_only=True)

    class Meta:
        model = EnterpriseMemory
        fields = '__all__'
        read_only_fields = (
            'organization', 'created_by', 'tokens_used', 'estimated_cost',
            'usage_count', 'embedding', 'embedding_model', 'created_at', 'updated_at'
        )


class ThreatRuleSerializer(serializers.ModelSerializer):
    organization_name = serializers.CharField(source='organization.name', read_only=True)

    class Meta:
        model = ThreatRule
        fields = '__all__'
        read_only_fields = ('created_at', 'updated_at')

    def validate_pattern(self, value):
        if len(value) > 500:
            raise serializers.ValidationError("Regex pattern must not exceed 500 characters.")
        try:
            re.compile(value)
        except re.error as exc:
            raise serializers.ValidationError(f"Invalid regular expression: {exc}")
        return value

    def validate_risk_score(self, value):
        if value < 0.0 or value > 100.0:
            raise serializers.ValidationError("risk_score must be between 0.0 and 100.0.")
        return value

