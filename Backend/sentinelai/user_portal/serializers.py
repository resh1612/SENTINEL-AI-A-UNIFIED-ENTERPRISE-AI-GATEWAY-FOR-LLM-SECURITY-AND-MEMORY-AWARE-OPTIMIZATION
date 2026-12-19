from rest_framework import serializers
from .models import ChatSession, ChatMessage, SavedResponse, Document

class ChatMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChatMessage
        fields = ['id', 'sender', 'text', 'created_at']


class ChatSessionSerializer(serializers.ModelSerializer):
    messages = ChatMessageSerializer(many=True, read_only=True)
    message_count = serializers.IntegerField(source='messages.count', read_only=True)

    class Meta:
        model = ChatSession
        fields = ['id', 'user', 'assistant', 'title', 'messages', 'message_count', 'created_at', 'updated_at']
        read_only_fields = ['user', 'created_at', 'updated_at']


class SavedResponseSerializer(serializers.ModelSerializer):
    class Meta:
        model = SavedResponse
        fields = ['id', 'user', 'prompt', 'response', 'created_at']
        read_only_fields = ['user', 'created_at']


class DocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Document
        fields = ['id', 'user', 'title', 'content', 'doc_type', 'template_type', 'created_at', 'updated_at']
        read_only_fields = ['user', 'created_at', 'updated_at']
