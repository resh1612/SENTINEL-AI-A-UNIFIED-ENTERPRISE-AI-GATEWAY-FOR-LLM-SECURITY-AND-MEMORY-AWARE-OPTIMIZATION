import base64
import string
from django.core.management.base import BaseCommand, CommandError
from applications.encryption import (
    APIKeyEncryptionError,
    encrypt_api_key,
    get_fernet,
    is_fernet_encrypted,
)
from applications.models import Application


def _decode_legacy_base64(value: str):
    """Attempt strict Base64 decoding to printable UTF-8 text; return None if ambiguous."""
    try:
        raw_bytes = base64.b64decode(value.encode('utf-8'), validate=True)
        decoded = raw_bytes.decode('utf-8')
    except Exception:
        return None
    if not decoded or any(ch not in string.printable for ch in decoded):
        return None
    return decoded


class Command(BaseCommand):
    help = 'Safely inspects or migrates legacy non-Fernet Application API keys to Fernet encryption.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--apply',
            action='store_true',
            help='Apply encryption migration to legacy Base64 records. Without this flag, runs in dry-run mode.',
        )
        parser.add_argument(
            '--assume-plaintext',
            action='store_true',
            help='If a legacy value is not valid Base64, treat it as raw plaintext rather than skipping.',
        )

    def handle(self, *args, **options):
        apply_changes = options['apply']
        assume_plaintext = options['assume_plaintext']

        try:
            get_fernet()
        except APIKeyEncryptionError as exc:
            raise CommandError(f"Cannot run migration: {exc}") from exc

        apps = Application.objects.exclude(encrypted_api_key='')
        migrated = 0
        skipped = 0
        already_encrypted = 0

        for app in apps:
            stored = app.encrypted_api_key
            if is_fernet_encrypted(stored):
                if app.key_rotation_required:
                    if apply_changes:
                        app.key_rotation_required = False
                        app.save(update_fields=['key_rotation_required', 'updated_at'])
                already_encrypted += 1
                continue

            legacy_plain = _decode_legacy_base64(stored)
            source_kind = 'legacy_base64'
            if legacy_plain is None:
                if assume_plaintext:
                    legacy_plain = stored
                    source_kind = 'plaintext_fallback'
                else:
                    skipped += 1
                    self.stdout.write(
                        self.style.WARNING(
                            f"Skipping Application id={app.id} ('{app.name}'): unrecognized legacy format. Rotate key manually."
                        )
                    )
                    continue

            if apply_changes:
                app.encrypted_api_key = encrypt_api_key(legacy_plain)
                app.key_rotation_required = False
                app.save(update_fields=['encrypted_api_key', 'key_rotation_required', 'updated_at'])
                self.stdout.write(
                    self.style.SUCCESS(
                        f"Migrated Application id={app.id} ('{app.name}') from {source_kind} to Fernet."
                    )
                )
            else:
                self.stdout.write(
                    f"[DRY-RUN] Would migrate Application id={app.id} ('{app.name}') from {source_kind} to Fernet."
                )
            migrated += 1

        mode = "APPLIED" if apply_changes else "DRY-RUN"
        self.stdout.write(
            f"[{mode}] Summary: {already_encrypted} already encrypted, {migrated} migrated, {skipped} skipped."
        )
