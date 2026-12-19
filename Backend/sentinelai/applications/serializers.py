from rest_framework import serializers
from .encryption import APIKeyEncryptionError, LegacyAPIKeyError
from .models import Application


class ApplicationSerializer(serializers.ModelSerializer):
    api_key = serializers.CharField(write_only=True, required=False, allow_blank=True, style={'input_type': 'password'})
    masked_api_key = serializers.SerializerMethodField()

    class Meta:
        model = Application
        fields = (
            'id',
            'name',
            'organization',
            'provider',
            'model_name',
            'api_key',
            'masked_api_key',
            'key_rotation_required',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('id', 'key_rotation_required', 'created_at', 'updated_at')

    def get_masked_api_key(self, obj):
        if not obj.encrypted_api_key:
            return ""
        try:
            key = obj.api_key
        except LegacyAPIKeyError:
            return "[ROTATION_REQUIRED]"
        except APIKeyEncryptionError:
            return "[DECRYPTION_UNAVAILABLE]"

        if not key:
            return ""
        if len(key) <= 8:
            return "****"
        return f"{key[:4]}...{key[-4:]}"

    def validate(self, data):
        request = self.context.get('request')
        if request and request.user:
            user = request.user
            org = data.get('organization')
            if org and not user.is_superuser:
                if user.organization != org:
                    raise serializers.ValidationError({"organization": "You cannot associate applications with an organization you do not belong to."})
        return data

    def create(self, validated_data):
        api_key = validated_data.pop('api_key', None)
        app = Application(**validated_data)
        if api_key:
            try:
                app.api_key = api_key
            except APIKeyEncryptionError as exc:
                raise serializers.ValidationError({"api_key": str(exc)}) from exc
        app.save()
        return app

    def update(self, instance, validated_data):
        api_key = validated_data.pop('api_key', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if api_key:
            try:
                instance.api_key = api_key
            except APIKeyEncryptionError as exc:
                raise serializers.ValidationError({"api_key": str(exc)}) from exc
        instance.save()
        return instance
