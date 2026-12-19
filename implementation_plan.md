# SentinelAI Backend Implementation Plan

This document details the architectural design and proposed implementation steps for the four modules of SentinelAI: **Authentication**, **Organization Management**, **Applications**, and **AI Gateway**.

---

## User Review Required

Please review the architectural decisions, security practices, and open questions below before approving the plan.

> [!IMPORTANT]
> - **Custom User Model**: Setting up `accounts.User` as the custom user model requires resetting the database migrations if any migrations have already been run. Since this is a fresh setup (`db.sqlite3` exists but only contains default django tables, system check passes), we can perform this safely.
> - **API Key Security**: For this module, API keys will be stored in the database. In the proposed plan, we will create a property that performs simple base64 encoding/decryption as a placeholder and add extensive comments/logs indicating how/where to integrate production secrets managers (e.g., HashiCorp Vault, AWS Secrets Manager, or KMS).
> - **LLM Gateway Mock Fallback**: To facilitate testing without requiring actual API keys for OpenAI, Gemini, or Claude, the AI Gateway will return high-quality mocked responses when no valid API key is supplied or when a dummy key is detected.

---

## Open Questions

Please provide feedback or instructions on these points:

> [!NOTE]
> 1. **Registration Flow**: Should registering a user automatically create an organization for them, or should registration and organization creation be separate? We propose registration creates a standalone user, and they can either create an organization (becoming its Admin) or be assigned to an existing organization by an Admin.
> 2. **Role Hierarchy**: We assume a hierarchy where:
>    - `Admin`: Can perform all CRUD operations on their organization and its applications.
>    - `Manager`: Can view organization details, read/write applications within their organization, but cannot modify the organization itself.
>    - `User`: Can view organization details and view applications, and call the AI Gateway, but cannot modify settings or applications.
>    Is this hierarchy aligned with your requirements?

---

## Proposed Changes

We will create/modify files across five components: Settings, Accounts, Organizations, Applications, and AI Gateway.

```mermaid
graph TD
    User -->|Authenticates| Accounts[Accounts Module]
    User -->|Belongs to| Org[Organization Module]
    Org -->|Has many| App[Applications Module]
    Gateway[AI Gateway] -->|Authenticates requests| Accounts
    Gateway -->|Loads settings| Org
    Gateway -->|Uses credentials| App
    Gateway -->|Filters prompt| Threat[Threat Detection]
    Gateway -->|Calls LLM API / Mock| LLM[LLM Client]
    Gateway -->|Filters output| Resp[Response Validator]
    Gateway -->|Logs transactions| RequestLog[(Request Log)]
```

---

### [Component 1] Settings & Project Setup

#### [MODIFY] [settings.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/sentinelai/settings.py)
- Register `rest_framework`, `rest_framework_simplejwt`, `rest_framework_simplejwt.token_blacklist`, `corsheaders`.
- Register our local apps: `accounts`, `organizations`, `applications`, `ai_gateway`.
- Add `AUTH_USER_MODEL = 'accounts.User'`.
- Define `REST_FRAMEWORK` configuration:
  - Default Authentication: `rest_framework_simplejwt.authentication.JWTAuthentication`.
  - Default Permissions: `rest_framework.permissions.IsAuthenticated`.
- Configure SimpleJWT settings:
  - Token lifetimes, rotation (`ROTATE_REFRESH_TOKENS = True`), and blacklisting (`BLACKLIST_AFTER_ROTATION = True`).

#### [MODIFY] [urls.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/sentinelai/urls.py)
- Wire up sub-app URLs:
  - `/api/auth/` -> `accounts.urls`
  - `/api/organizations/` -> `organizations.urls`
  - `/api/applications/` -> `applications.urls`
  - `/api/gateway/` -> `ai_gateway.urls`

---

### [Component 2] Authentication & Accounts Module

#### [MODIFY] [models.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/accounts/models.py)
- Implement `User` model inheriting from `AbstractBaseUser` and `PermissionsMixin`.
- Key fields:
  - `email` (EmailField, unique=True, db_index=True)
  - `first_name` (CharField)
  - `last_name` (CharField)
  - `role` (CharField with choices: `'admin'`, `'manager'`, `'user'`; default is `'user'`)
  - `organization` (ForeignKey to `organizations.Organization`, nullable, `on_delete=models.SET_NULL`)
  - `is_active` (BooleanField, default=True)
  - `is_staff` (BooleanField, default=False)
- Implement `UserManager` to handle `create_user` and `create_superuser` using email as username.

#### [NEW] [permissions.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/accounts/permissions.py)
- Implement custom permission classes:
  - `IsAdmin`: Checks if user is authenticated and has role `'admin'`.
  - `IsManager`: Checks if user is authenticated and has role `'manager'` or `'admin'`.
  - `IsOrganizationAdmin`: Checks if user belongs to the same organization and has role `'admin'`.

#### [NEW] [serializers.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/accounts/serializers.py)
- `UserRegistrationSerializer`: Handles signup, validates password using Django's password validation rules, and hashes password.
- `UserSerializer` / `UserProfileSerializer`: Serializes user details including email, role, and organization.

#### [MODIFY] [views.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/accounts/views.py)
- `RegistrationView`: Custom signup API, returns token on success or user metadata.
- `LogoutView`: Custom logout API that blacklists the simplejwt refresh token.
- `ProfileView`: Detail endpoint (retrieve, update) for the currently authenticated user.

#### [NEW] [urls.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/accounts/urls.py)
- `/register/` -> `RegistrationView`
- `/login/` -> `TokenObtainPairView` (from simplejwt)
- `/token/refresh/` -> `TokenRefreshView` (from simplejwt)
- `/logout/` -> `LogoutView`
- `/profile/` -> `ProfileView`

---

### [Component 3] Organization Management Module

#### [MODIFY] [models.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/organizations/models.py)
- `Organization` Model:
  - `name` (CharField, unique)
  - `description` (TextField)
  - `settings` (JSONField with default configurations like `{ "threat_detection_enabled": true, "response_validation_enabled": true }`)
  - `created_at` (DateTimeField)
  - `updated_at` (DateTimeField)

#### [NEW] [serializers.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/organizations/serializers.py)
- `OrganizationSerializer`: CRUD serialization.
- `UserAssignmentSerializer`: Validates assigning a user (by ID or email) to an organization.

#### [MODIFY] [views.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/organizations/views.py)
- `OrganizationViewSet`:
  - CRUD operations using `ModelViewSet`.
  - Implement permission controls:
    - Anyone authenticated can list/retrieve.
    - Only organization admins (`IsOrganizationAdmin`) can modify (`update`, `partial_update`, `destroy`) the organization details.
  - Implement `@action` `assign_user` (POST):
    - Assigns a user to the organization.
    - Restricted to the organization's admin or global admin.

#### [NEW] [urls.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/organizations/urls.py)
- Map `OrganizationViewSet` using DRF `DefaultRouter`.

---

### [Component 4] Applications Module

We will create a new Django app called `applications` to cleanly isolate this module.

#### [NEW] [models.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/applications/models.py)
- `Application` Model:
  - `name` (CharField)
  - `organization` (ForeignKey to `Organization`, related_name='applications', on_delete=models.CASCADE)
  - `provider` (CharField with choices: `'openai'`, `'gemini'`, `'claude'`)
  - `model_name` (CharField)
  - `encrypted_api_key` (TextField, stores encrypted key)
  - Implement setter/getter property `api_key` with base64 placeholder logic and detailed security warnings.
  - `created_at` (DateTimeField)
  - `updated_at` (DateTimeField)

#### [NEW] [serializers.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/applications/serializers.py)
- `ApplicationSerializer`:
  - Serializer for CRUD.
  - Mark `api_key` as write-only or mask it (e.g. `sk-...xxxx`) in retrieve operations to prevent leakage.
  - Validate that the creator belongs to the organization they are adding the application to.

#### [NEW] [views.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/applications/views.py)
- `ApplicationViewSet`:
  - CRUD operations using `ModelViewSet`.
  - Filter `get_queryset()` to ensure users only see applications belonging to their own organization:
    `queryset = Application.objects.filter(organization=request.user.organization)`
  - Restrict write actions (create, update, delete) to Admins and Managers of the organization.

#### [NEW] [urls.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/applications/urls.py)
- Map `ApplicationViewSet` using DRF `DefaultRouter`.

---

### [Component 5] AI Gateway Module

#### [MODIFY] [models.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/models.py)
- `RequestLog` Model:
  - `user` (ForeignKey to User, null=True, on_delete=models.SET_NULL)
  - `organization` (ForeignKey to Organization, null=True, on_delete=models.SET_NULL)
  - `application` (ForeignKey to Application, null=True, on_delete=models.SET_NULL)
  - `prompt` (TextField)
  - `response` (TextField, blank=True, null=True)
  - `provider` (CharField)
  - `model_name` (CharField)
  - `threat_detected` (BooleanField)
  - `threat_details` (JSONField, default=dict)
  - `response_valid` (BooleanField)
  - `response_validation_details` (JSONField, default=dict)
  - `latency` (FloatField, response time in seconds)
  - `created_at` (DateTimeField, auto_now_add=True)

#### [NEW] [threat_detection.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/threat_detection.py)
- Implement static checks to scan prompt for:
  - SQL injection patterns (`UNION SELECT`, `' OR 1=1`)
  - Common Prompt Injection strings (`ignore previous instructions`, `bypass safety`)
  - Return `(is_threat: bool, details: dict)`.

#### [NEW] [response_validator.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/response_validator.py)
- Implement checks on LLM response:
  - PII patterns (email detection, phone numbers, dummy credit card regex)
  - Toxic or blocked words
  - Return `(is_valid: bool, details: dict)`.

#### [NEW] [llm_client.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/llm_client.py)
- Build an abstraction that accepts application credentials (provider, model, API key) and prompt.
- Perform real API calls via `httpx` or `openai` if a valid key is provided.
- Return a generated mock response if the key is empty or a placeholder (e.g., starts with `placeholder_` or `mock_`), ensuring the system remains executable and testable in local development.

#### [NEW] [serializers.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/serializers.py)
- `GatewayPromptSerializer`: Validates payload containing `application` ID and `prompt` (string).

#### [MODIFY] [views.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/views.py)
- `AIGatewayView` (APIView):
  - Authenticate request.
  - Validate that the application belongs to the user's organization.
  - Load organization settings (e.g. check if threat detection is enabled).
  - Call `Threat Detection`. If threat is found and config dictates blocking, reject request with HTTP 400.
  - Measure call latency.
  - Forward request to `llm_client.py`.
  - Validate response using `Response Validator`.
  - Log details into `RequestLog`.
  - Return validated response.

#### [NEW] [urls.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/urls.py)
- Route POST `/` -> `AIGatewayView`

---

## Verification Plan

### Automated Tests
We will write a comprehensive unit test suite in `tests.py` files for each app:
- **Accounts**:
  - Test registration with valid/invalid passwords.
  - Test login and JWT token generation/refresh.
  - Test profile retrieval and editing.
- **Organizations**:
  - Test organization creation, retrieval, and updating.
  - Test permission validation (only Organization Admins can edit).
  - Test assigning users.
- **Applications**:
  - Test application CRUD.
  - Test ownership validation (users cannot view applications of another organization).
  - Test masking of the API key in serializer outputs.
- **AI Gateway**:
  - Test sending prompts.
  - Test threat detection blocking logic.
  - Test LLM client with mock fallback.
  - Test response validation (blocking when PII/threats leak).
  - Test request logging.

To run the automated tests:
```powershell
python manage.py test
```

### Manual Verification
We will run the Django local development server:
```powershell
python manage.py runserver
```
And use curl, Postman, or a Python script to verify endpoints:
1. Register a user (Admin) -> `POST /api/auth/register/`
2. Login -> `POST /api/auth/login/` (receive tokens)
3. Create organization -> `POST /api/organizations/` (authenticated)
4. Assign user to organization -> `POST /api/organizations/{id}/assign_user/`
5. Create application under organization -> `POST /api/applications/`
6. Call gateway -> `POST /api/gateway/` (with prompt and application ID)
7. Check response and database logs.
