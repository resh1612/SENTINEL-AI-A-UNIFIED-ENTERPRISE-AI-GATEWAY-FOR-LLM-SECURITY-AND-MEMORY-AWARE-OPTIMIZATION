from rest_framework import serializers
from django.contrib.auth import get_user_model
from .models import Organization, Policy

User = get_user_model()

class OrganizationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = ('id', 'name', 'description', 'settings', 'created_at', 'updated_at')
        read_only_fields = ('id', 'created_at', 'updated_at')

class UserAssignmentSerializer(serializers.Serializer):
    user_email = serializers.EmailField()

    def validate_user_email(self, value):
        if not User.objects.filter(email=value).exists():
            raise serializers.ValidationError("User with this email does not exist.")
        return value

class PolicySerializer(serializers.ModelSerializer):
    class Meta:
        model = Policy
        fields = ('id', 'organization', 'name', 'description', 'policy_type', 'config', 'is_enabled', 'created_at', 'updated_at')
        read_only_fields = ('id', 'created_at', 'updated_at')

    def validate(self, data):
        request = self.context.get('request')
        if request and request.user:
            user = request.user
            org = data.get('organization')
            if org and not user.is_superuser:
                if user.organization != org:
                    raise serializers.ValidationError({"organization": "You cannot manage policies for another organization."})
        return data
