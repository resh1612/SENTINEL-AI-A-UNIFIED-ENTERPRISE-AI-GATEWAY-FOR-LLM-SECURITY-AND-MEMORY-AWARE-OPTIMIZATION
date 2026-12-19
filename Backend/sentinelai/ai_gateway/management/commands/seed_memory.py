import os
import json
import random
import secrets
from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone
from django.contrib.auth import get_user_model
from organizations.models import Organization
from applications.models import Application
from ai_gateway.models import RequestLog, EnterpriseMemory
from sentinelai.settings import BASE_DIR

User = get_user_model()


class Command(BaseCommand):
    help = 'Idempotently seeds database with sample Enterprise Memory cache items and audit logs without deleting existing data.'

    def handle(self, *args, **options):
        self.stdout.write(self.style.WARNING("Starting idempotent database seeding process..."))

        # 1. Load sample dataset JSON
        json_path = os.path.join(BASE_DIR, 'sample_memory_data.json')
        if not os.path.exists(json_path):
            self.stdout.write(self.style.ERROR(f"Error: Dataset file not found at {json_path}"))
            return

        with open(json_path, 'r', encoding='utf-8') as f:
            data = json.load(f)

        # 2. Ensure default Organization exists (idempotent)
        org, org_created = Organization.objects.get_or_create(
            name="Defenders AI",
            defaults={
                "description": "Primary security and enterprise defense group.",
                "settings": {
                    "threat_detection_enabled": True,
                    "response_validation_enabled": True,
                    "memory_caching_enabled": True,
                    "memory_similarity_threshold": 0.85,
                },
            },
        )
        org_status = "Created" if org_created else "Verified existing"
        self.stdout.write(self.style.SUCCESS(f"Organization {org_status}: '{org.name}'"))

        # 3. Ensure default Admin User exists without hardcoding or printing passwords
        admin_email = os.environ.get("SEED_ADMIN_EMAIL", "admin@sentinelai.com").strip()
        admin_password = os.environ.get("SEED_ADMIN_PASSWORD", "").strip()
        admin_user = User.objects.filter(email=admin_email).first()
        if not admin_user:
            initial_password = admin_password or secrets.token_urlsafe(16)
            admin_user = User.objects.create_superuser(
                email=admin_email,
                password=initial_password,
                organization=org,
                first_name="Admin",
                last_name="Sentinel",
            )
            if admin_password:
                self.stdout.write(self.style.SUCCESS(f"Superuser Account Created: '{admin_email}'"))
            else:
                self.stdout.write(
                    self.style.WARNING(
                        f"Superuser Account Created: '{admin_email}' with a random password "
                        "(set SEED_ADMIN_PASSWORD or reset via manage.py changepassword)."
                    )
                )
        else:
            if admin_user.organization is None:
                admin_user.organization = org
                admin_user.save(update_fields=["organization"])
            self.stdout.write(self.style.SUCCESS(f"User Account Verified: '{admin_email}'"))

        # 4. Ensure default AI Application exists without deleting existing apps or hardcoding keys
        gemini_app, app_created = Application.objects.get_or_create(
            name="Production Gemini",
            organization=org,
            defaults={
                "provider": "gemini",
                "model_name": "gemini-2.5-flash",
            },
        )
        seed_gemini_key = (
            os.environ.get("SEED_GEMINI_API_KEY", "").strip()
            or os.environ.get("GEMINI_API_KEY", "").strip()
        )
        if app_created and seed_gemini_key:
            gemini_app.api_key = seed_gemini_key
            gemini_app.save()
        elif app_created:
            gemini_app.api_key = "placeholder_gemini_key"
            gemini_app.save()

        app_status = "Created" if app_created else "Verified existing"
        self.stdout.write(self.style.SUCCESS(f"Application {app_status}: '{gemini_app.name}'"))

        # 5. Idempotently seed Enterprise Memory entries (preserving existing records)
        mem_created_count = 0
        mem_existing_count = 0
        for item in data.get("memories", []):
            assistant = item.get("assistant", "general")
            defaults = {
                "application": gemini_app,
                "response": item["response"],
                "is_verified": item.get("is_verified", True),
                "usage_count": item.get("usage_count", 0),
                "created_by": admin_user,
                "tokens_used": len(item["prompt"].split()) + len(item["response"].split()),
                "estimated_cost": round(
                    0.001 * (len(item["prompt"].split()) + len(item["response"].split())),
                    4,
                ),
            }
            _, created = EnterpriseMemory.objects.get_or_create(
                organization=org,
                prompt=item["prompt"],
                assistant=assistant,
                defaults=defaults,
            )
            if created:
                mem_created_count += 1
            else:
                mem_existing_count += 1
        self.stdout.write(
            self.style.SUCCESS(
                f"Enterprise Memory: {mem_created_count} created, {mem_existing_count} already existed."
            )
        )

        # 6. Idempotently seed RequestLog entries (preserving existing logs)
        log_created_count = 0
        log_existing_count = 0
        for item in data.get("logs", []):
            if RequestLog.objects.filter(
                organization=org,
                prompt=item["prompt"],
                action_taken=item["action_taken"],
            ).exists():
                log_existing_count += 1
                continue

            days_ago = item.get("days_ago", 0)
            log_time = timezone.now() - timedelta(
                days=days_ago,
                hours=random.randint(1, 12),
                minutes=random.randint(0, 59),
            )

            is_threat = item["action_taken"] == "blocked_threat"
            is_policy = item["action_taken"] == "blocked_policy"
            is_blocked = is_threat or is_policy
            selected_app = gemini_app

            log = RequestLog.objects.create(
                user=admin_user,
                organization=org,
                application=selected_app,
                prompt=item["prompt"],
                response=item["response"],
                provider=selected_app.provider,
                model_name=selected_app.model_name,
                threat_detected=is_threat,
                threat_details=(
                    {
                        "classification": "JAILBREAK",
                        "threats": [{"type": "JAILBREAK", "description": "Scan details."}],
                    }
                    if is_threat
                    else {}
                ),
                response_valid=(item["action_taken"] != "blocked_threat"),
                response_validation_details={},
                risk_score=95.0 if is_threat else 10.0,
                confidence_score=100.0,
                action_taken=item["action_taken"],
                latency=item["latency"],
                response_source=item["response_source"],
                memory_hit=item["memory_hit"],
                similarity_score=item["similarity_score"],
                tokens_used=item["tokens_used"],
                estimated_cost=item["estimated_cost"],
                cost_saved=item["cost_saved"],
                heuristic_score=(
                    100.0
                    if is_blocked
                    else (
                        item["similarity_score"] * 100.0
                        if item["memory_hit"]
                        else random.uniform(85.0, 95.0)
                    )
                ),
                rules_executed_count=2,
                constraints_passed_count=6 if is_blocked else 7,
                constraints_failed_count=1 if is_blocked else 0,
                decision_metadata={
                    "csp_satisfied": not is_blocked,
                    "constraints_passed": (
                        [
                            "user_authenticated",
                            "org_active",
                            "sufficient_permissions",
                            "policy_allows_request",
                            "api_quota_available",
                            "threat_level_acceptable",
                        ]
                        if is_blocked
                        else [
                            "user_authenticated",
                            "org_active",
                            "sufficient_permissions",
                            "policy_allows_request",
                            "api_quota_available",
                            "threat_level_acceptable",
                            "ai_model_available",
                        ]
                    ),
                    "constraints_failed": (
                        ["threat_level_acceptable"]
                        if is_threat
                        else (["policy_allows_request"] if is_policy else [])
                    ),
                    "heuristic_decision": (
                        "block"
                        if is_blocked
                        else ("cache" if item["memory_hit"] else "llm")
                    ),
                    "decision_trace": [
                        {"rule": "Rule 1", "description": "Auth pass"},
                        {
                            "rule": "Rule 4"
                            if is_threat
                            else (
                                "Rule 5"
                                if is_policy
                                else ("Rule 2" if item["memory_hit"] else "Rule 3")
                            ),
                            "description": "Fired",
                        },
                    ],
                },
            )
            RequestLog.objects.filter(id=log.id).update(created_at=log_time)
            log_created_count += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Audit Logs: {log_created_count} created, {log_existing_count} already existed."
            )
        )
        self.stdout.write(self.style.SUCCESS("Idempotent Database Seeding Completed Successfully!"))
