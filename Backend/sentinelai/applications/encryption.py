from django.conf import settings
from cryptography.fernet import Fernet, InvalidToken

FERNET_PREFIX = "fernet:v1:"


class APIKeyEncryptionError(ValueError):
    """Base error raised when encrypting or decrypting an application API key fails."""


class MissingEncryptionKeyError(APIKeyEncryptionError):
    """Raised when FERNET_ENCRYPTION_KEY is missing or empty."""


class InvalidEncryptionKeyError(APIKeyEncryptionError):
    """Raised when FERNET_ENCRYPTION_KEY is malformed."""


class APIKeyDecryptionError(APIKeyEncryptionError):
    """Raised when a Fernet-encrypted API key cannot be decrypted with the active key."""


class LegacyAPIKeyError(APIKeyEncryptionError):
    """Raised when an application holds an unmigrated legacy (non-Fernet) credential."""


def get_fernet() -> Fernet:
    """Return a configured Fernet cipher instance or raise an explicit key error."""
    key = getattr(settings, "FERNET_ENCRYPTION_KEY", None)
    if not key or not str(key).strip():
        raise MissingEncryptionKeyError(
            "FERNET_ENCRYPTION_KEY is not configured in settings/environment."
        )
    key_bytes = key.strip().encode("utf-8") if isinstance(key, str) else key
    try:
        return Fernet(key_bytes)
    except (ValueError, TypeError) as exc:
        raise InvalidEncryptionKeyError(
            "FERNET_ENCRYPTION_KEY is invalid; expected a 32-byte url-safe base64 key."
        ) from exc


def is_fernet_encrypted(stored_value: str) -> bool:
    """Return True if the stored value carries the versioned Fernet prefix."""
    return bool(stored_value and stored_value.startswith(FERNET_PREFIX))


def encrypt_api_key(plaintext: str) -> str:
    """Encrypt a plaintext API key using authenticated Fernet encryption."""
    if not plaintext:
        return ""
    cipher = get_fernet()
    token = cipher.encrypt(plaintext.encode("utf-8")).decode("utf-8")
    return f"{FERNET_PREFIX}{token}"


def decrypt_api_key(stored_value: str) -> str:
    """Decrypt a stored Fernet API key, failing closed on legacy or invalid tokens."""
    if not stored_value:
        return ""
    if stored_value.startswith(FERNET_PREFIX):
        token = stored_value[len(FERNET_PREFIX):]
    elif stored_value.startswith("gAAAAAB"):
        token = stored_value
    else:
        raise LegacyAPIKeyError(
            "Stored API key uses legacy unencrypted encoding and requires rotation or migration."
        )

    cipher = get_fernet()
    try:
        return cipher.decrypt(token.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise APIKeyDecryptionError(
            "Failed to decrypt API key: invalid encryption key or corrupted token."
        ) from exc
