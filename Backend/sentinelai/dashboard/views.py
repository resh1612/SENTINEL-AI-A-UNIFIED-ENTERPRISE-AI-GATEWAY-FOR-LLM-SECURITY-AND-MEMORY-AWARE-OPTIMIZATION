from django.utils import timezone
from datetime import timedelta
from django.db.models import Count, Sum, Avg
from django.db.models.functions import TruncDate
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from ai_gateway.models import RequestLog, EnterpriseMemory

from accounts.permissions import IsManager

class DashboardAnalyticsView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    def get(self, request):
        user = request.user
        if user.is_superuser:
            base_logs = RequestLog.objects.all()
            base_memories = EnterpriseMemory.objects.all()
        elif user.organization:
            base_logs = RequestLog.objects.filter(organization=user.organization)
            base_memories = EnterpriseMemory.objects.filter(organization=user.organization)
        else:
            return Response({
                "total_requests": 0,
                "safe_requests": 0,
                "blocked_requests": 0,
                "high_risk_prompts": 0,
                "daily_activity": [],
                "threat_categories": {},
                "top_users": [],
                "model_usage": [],
                # Memory metrics defaults
                "llm_api_calls": 0,
                "api_calls_saved": 0,
                "memory_hits": 0,
                "memory_misses": 0,
                "cache_hit_rate": 0.0,
                "token_usage": 0,
                "estimated_api_cost": 0.0,
                "cost_saved": 0.0,
                "top_reused_prompts": [],
                "most_frequently_asked_questions": [],
                "response_source_distribution": {"memory": 0, "llm": 0}
            })

        # 1. Total, Safe, Blocked, and High-Risk counts
        total_requests = base_logs.count()
        safe_requests = base_logs.filter(action_taken='allowed').count()
        blocked_requests = base_logs.filter(action_taken__in=['blocked_threat', 'blocked_policy']).count()
        high_risk_prompts = base_logs.filter(risk_score__gte=70.0).count()

        # 2. Daily Activity (past 30 days)
        thirty_days_ago = timezone.now().date() - timedelta(days=30)
        daily_counts = (
            base_logs.filter(created_at__date__gte=thirty_days_ago)
            .annotate(date=TruncDate('created_at'))
            .values('date')
            .annotate(count=Count('id'))
            .order_by('date')
        )
        daily_activity = [
            {"date": str(item['date']), "count": item['count']}
            for item in daily_counts
        ]

        # 3. Threat Categories Count
        threats = base_logs.filter(threat_detected=True).values('threat_details')
        threat_categories = {
            "SQL_INJECTION": 0,
            "PROMPT_INJECTION": 0,
            "JAILBREAK": 0,
            "SENSITIVE_REQUEST": 0,
        }
        for log in threats:
            details = log['threat_details'] or {}
            classification = details.get('classification')
            if classification in threat_categories:
                threat_categories[classification] += 1
            else:
                for t in details.get('threats', []):
                    t_type = t.get('type')
                    if t_type in threat_categories:
                        threat_categories[t_type] += 1

        # 4. Top Users (Most active callers)
        top_user_logs = (
            base_logs.values('user__email')
            .annotate(count=Count('id'))
            .order_by('-count')[:5]
        )
        top_users = [
            {"email": item['user__email'] or "Unknown User", "count": item['count']}
            for item in top_user_logs
        ]

        # 5. Model Usage
        model_usage_logs = (
            base_logs.values('provider', 'model_name')
            .annotate(count=Count('id'))
            .order_by('-count')
        )
        model_usage = [
            {
                "provider": item['provider'],
                "model_name": item['model_name'],
                "count": item['count']
            }
            for item in model_usage_logs
        ]

        # 6. Enterprise Memory Metrics
        memory_hits = base_logs.filter(memory_hit=True).count()
        memory_misses = base_logs.filter(memory_hit=False).count()
        llm_api_calls = base_logs.filter(response_source='llm', action_taken='allowed').count()
        api_calls_saved = memory_hits
        cache_hit_rate = round((memory_hits / total_requests * 100), 2) if total_requests > 0 else 0.0

        estimated_api_cost = base_logs.aggregate(total=Sum('estimated_cost'))['total'] or 0.0
        cost_saved = base_logs.aggregate(total=Sum('cost_saved'))['total'] or 0.0
        token_usage = base_logs.aggregate(total=Sum('tokens_used'))['total'] or 0

        # Round values for clean presentation
        estimated_api_cost = round(estimated_api_cost, 4)
        cost_saved = round(cost_saved, 4)

        # 7. AI Gateway Decision Engine Analytics
        requests_processed = base_logs.filter(action_taken='allowed').count()
        requests_rejected = base_logs.exclude(action_taken='allowed').count()
        rules_executed = base_logs.aggregate(total=Sum('rules_executed_count'))['total'] or 0
        constraints_passed = base_logs.aggregate(total=Sum('constraints_passed_count'))['total'] or 0
        constraints_failed = base_logs.aggregate(total=Sum('constraints_failed_count'))['total'] or 0
        average_heuristic_score = round(base_logs.aggregate(avg=Avg('heuristic_score'))['avg'] or 0.0, 2)

        # Top Reused Prompts
        top_reused_items = base_memories.order_by('-usage_count')[:5]
        top_reused_prompts = [
            {
                "prompt": item.prompt,
                "response": item.response,
                "count": item.usage_count
            }
            for item in top_reused_items
        ]

        # Distribution count
        response_source_distribution = {
            "memory": memory_hits,
            "llm": base_logs.filter(response_source='llm').count()
        }

        return Response({
            "total_requests": total_requests,
            "safe_requests": safe_requests,
            "blocked_requests": blocked_requests,
            "high_risk_prompts": high_risk_prompts,
            "daily_activity": daily_activity,
            "threat_categories": threat_categories,
            "top_users": top_users,
            "model_usage": model_usage,
            # Memory addition
            "llm_api_calls": llm_api_calls,
            "api_calls_saved": api_calls_saved,
            "memory_hits": memory_hits,
            "memory_misses": memory_misses,
            "cache_hit_rate": cache_hit_rate,
            "token_usage": token_usage,
            "estimated_api_cost": estimated_api_cost,
            "cost_saved": cost_saved,
            "top_reused_prompts": top_reused_prompts,
            "most_frequently_asked_questions": top_reused_prompts,
            "response_source_distribution": response_source_distribution,
            # New Decision Engine Analytics
            "requests_processed": requests_processed,
            "requests_rejected": requests_rejected,
            "rules_executed": rules_executed,
            "constraints_passed": constraints_passed,
            "constraints_failed": constraints_failed,
            "average_heuristic_score": average_heuristic_score,
            "llm_requests": llm_api_calls,
            "cached_responses_returned": memory_hits,
            "high_risk_requests": high_risk_prompts
        })

