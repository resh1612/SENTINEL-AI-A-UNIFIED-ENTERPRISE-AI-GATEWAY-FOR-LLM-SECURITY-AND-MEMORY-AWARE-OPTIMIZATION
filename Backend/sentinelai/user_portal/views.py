from rest_framework import viewsets, status
from rest_framework.views import APIView
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.db.models import Sum, Count

from ai_gateway.models import RequestLog
from applications.models import Application
from .models import ChatSession, ChatMessage, SavedResponse, Document
from .serializers import ChatSessionSerializer, ChatMessageSerializer, SavedResponseSerializer, DocumentSerializer

def clean_user_response(response_text):
    if not response_text:
        return response_text
    lines = response_text.split('\n')
    filtered_lines = []
    for line in lines:
        stripped = line.strip()
        if (stripped.startswith('- Provider:') or 
            stripped.startswith('- Model:') or 
            stripped.startswith('- Active System Prompt:') or 
            stripped.startswith('- Input Prompt:') or
            stripped == 'Details:'):
            continue
        filtered_lines.append(line)
    result = '\n'.join(filtered_lines)
    while '\n\n\n' in result:
        result = result.replace('\n\n\n', '\n\n')
    return result.strip()

class ChatSessionViewSet(viewsets.ModelViewSet):
    serializer_class = ChatSessionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = ChatSession.objects.filter(user=self.request.user)
        assistant = self.request.query_params.get('assistant')
        if assistant:
            queryset = queryset.filter(assistant=assistant)
        return queryset.order_by('-updated_at')

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(detail=True, methods=['post'])
    def send_message(self, request, pk=None):
        session = self.get_object()
        
        app_id = request.data.get('application_id')
        if not app_id:
            return Response({"error": "application_id is required."}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            application = Application.objects.get(id=app_id)
        except Application.DoesNotExist:
            return Response({"error": "Application not found."}, status=status.HTTP_404_NOT_FOUND)

        prompt = request.data.get('prompt')
        if not prompt:
            return Response({"error": "prompt is required."}, status=status.HTTP_400_BAD_REQUEST)

        # 1. Save user message
        ChatMessage.objects.create(session=session, sender='user', text=prompt)

        # 2. Update session title if default
        if session.title == 'New Chat':
            clean_title = prompt[:40] + ('...' if len(prompt) > 40 else '')
            session.title = clean_title.strip()
            session.save()

        # 3. Call shared GatewayService directly (no RequestFactory)
        from ai_gateway.services import GatewayService

        payload, status_code = GatewayService.process_prompt(
            user=request.user,
            application=application,
            prompt=prompt,
            assistant=session.assistant,
        )

        # 4. Save AI response
        if status_code == status.HTTP_200_OK:
            ai_response = payload.get('response')
            cleaned_response = clean_user_response(ai_response)
            ChatMessage.objects.create(session=session, sender='ai', text=cleaned_response)
            if isinstance(payload, dict):
                payload['response'] = cleaned_response
        elif status_code == status.HTTP_400_BAD_REQUEST:
            reason_msg = payload.get('reason', 'Blocked by safety scan.')
            ChatMessage.objects.create(session=session, sender='ai', text=f"⚠️ BLOCKED: {reason_msg}")

        # Update updated_at timestamp on session
        session.save()

        return Response(payload, status=status_code)


class SavedResponseViewSet(viewsets.ModelViewSet):
    serializer_class = SavedResponseSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return SavedResponse.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class DocumentViewSet(viewsets.ModelViewSet):
    serializer_class = DocumentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Document.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(detail=False, methods=['post'])
    def upload(self, request):
        uploaded_file = request.FILES.get('file')
        if not uploaded_file:
            return Response({"error": "No file uploaded."}, status=status.HTTP_400_BAD_REQUEST)

        filename = uploaded_file.name
        content = self.extract_text(uploaded_file, filename)

        doc = Document.objects.create(
            user=request.user,
            title=filename,
            content=content,
            doc_type='uploaded'
        )
        return Response(DocumentSerializer(doc).data, status=status.HTTP_201_CREATED)

    def extract_text(self, uploaded_file, filename):
        content = ""
        ext = filename.split('.')[-1].lower() if '.' in filename else ""
        
        if ext == 'txt':
            try:
                content = uploaded_file.read().decode('utf-8')
            except Exception:
                try:
                    content = uploaded_file.read().decode('latin-1')
                except Exception as e:
                    content = f"Error reading text file: {str(e)}"
        
        elif ext == 'pdf':
            try:
                import pypdf
                reader = pypdf.PdfReader(uploaded_file)
                text_parts = []
                for page in reader.pages:
                    t = page.extract_text()
                    if t:
                        text_parts.append(t)
                content = "\n".join(text_parts)
                if not content.strip():
                    content = "[Scanned/Image PDF - No text could be extracted]"
            except ImportError:
                content = (
                    f"[PDF Mock Extraction Fallback for: {filename}]\n\n"
                    "SentinelAI PDF parsing server: This is simulated text extracted from your PDF document.\n"
                    "To enable real extraction, please run 'pip install pypdf'.\n\n"
                    "Document summary details: This document talks about enterprise guidelines and data governance workflows."
                )
            except Exception as e:
                content = f"Error parsing PDF file: {str(e)}"
                
        elif ext in ['docx', 'doc']:
            try:
                import docx
                doc = docx.Document(uploaded_file)
                text_parts = [p.text for p in doc.paragraphs]
                content = "\n".join(text_parts)
            except ImportError:
                content = (
                    f"[DOCX Mock Extraction Fallback for: {filename}]\n\n"
                    "SentinelAI DOCX parsing server: This is simulated text extracted from your DOCX file.\n"
                    "To enable real extraction, please run 'pip install python-docx'.\n\n"
                    "Document summary details: This file describes our Q3 business plan and security policy frameworks."
                )
            except Exception as e:
                content = f"Error parsing Word file: {str(e)}"
        
        else:
            try:
                content = uploaded_file.read().decode('utf-8', errors='ignore')
            except Exception:
                content = f"[Unsupported file format: .{ext}]"
                
        return content


class UserPortalSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        logs = RequestLog.objects.filter(user=user)

        total_requests = logs.count()
        allowed_requests = logs.filter(action_taken='allowed').count()
        blocked_requests = logs.filter(action_taken__in=['blocked_threat', 'blocked_policy']).count()
        
        tokens_used = logs.aggregate(total=Sum('tokens_used'))['total'] or 0
        cost_saved = logs.aggregate(total=Sum('cost_saved'))['total'] or 0.0
        avg_latency = logs.aggregate(avg=Sum('latency'))['avg'] or 0.0
        avg_latency = round(avg_latency / total_requests, 2) if total_requests > 0 else 0.0

        return Response({
            "total_requests": total_requests,
            "allowed_requests": allowed_requests,
            "blocked_requests": blocked_requests,
            "tokens_used": tokens_used,
            "cost_saved": round(cost_saved, 4),
            "avg_latency": avg_latency
        }, status=status.HTTP_200_OK)
