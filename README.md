# SENTINEL-AI — Unified Enterprise AI Gateway for LLM Security & Memory-Aware Optimization

SentinelAI is a full-stack enterprise AI gateway that sits between your users/applications and LLM providers (**OpenAI**, **Google Gemini**, **Anthropic Claude**, and **NVIDIA**). It enforces prompt threat scanning, organization policies, semantic memory caching, outbound response validation, and audit logging.

---

## Tech Stack

- **Backend:** Django 6, Django REST Framework, SimpleJWT, FastEmbed + NumPy (semantic embeddings), Cryptography (Fernet API key encryption), SQLite (default) / PostgreSQL (`psycopg2-binary`)
- **Frontend:** React 19, Vite 8, React Router 7, Axios, Oxlint

---

## Project Structure

```text
SENTINEL-AI-A-UNIFIED-ENTERPRISE-AI-GATEWAY-FOR-LLM-SECURITY-AND-MEMORY-AWARE-OPTIMIZATION/
├── Start-SentinelAI.bat        # One-click Windows launcher
├── Start-SentinelAI.ps1        # Startup automation (env, migrations, seed, servers)
├── sentinelai.ico              # Custom application icon
├── algorithms.md               # Algorithms and scoring reference
├── implementation_plan.md      # Architecture & implementation plan
├── LICENSE.txt                 # GNU GPL v3.0 license
├── Backend/
│   ├── requirements.txt        # Python dependencies
│   └── sentinelai/
│       ├── .env.example        # Backend environment template (API key placeholders)
│       ├── manage.py
│       ├── sample_memory_data.json
│       ├── sentinelai/         # Django settings, ASGI/WSGI, root URL routing
│       ├── accounts/           # Custom User model & SimpleJWT auth
│       ├── organizations/      # Organizations & Policy rules
│       ├── applications/       # Registered LLM apps & Fernet-encrypted API keys
│       ├── ai_gateway/         # GatewayService, semantic cache, ThreatRule, CSP/heuristics, LLMClient
│       ├── dashboard/          # Manager/Admin analytics API
│       └── user_portal/        # AI Assistants chat, saved responses, documents
└── Frontend/
    ├── .env.example            # Frontend API base URL template
    ├── package.json
    └── src/
        ├── context/            # AuthContext, ToastContext, DemoDataContext
        ├── services/api.js     # Centralized Axios client with JWT refresh
        ├── components/         # Sidebar, Navbar, ProtectedRoute, Icons, Toast, Markdown
        └── pages/              # Dashboard, Organizations, Applications, Memory, GatewayTester, Logs, Chat, Docs, Profile
```

---

## Method 1: One-Click Launch (Recommended on Windows)

1. **Clone the repository:**
   ```powershell
   git clone https://github.com/resh1612/SENTINEL-AI-A-UNIFIED-ENTERPRISE-AI-GATEWAY-FOR-LLM-SECURITY-AND-MEMORY-AWARE-OPTIMIZATION.git
   cd SENTINEL-AI-A-UNIFIED-ENTERPRISE-AI-GATEWAY-FOR-LLM-SECURITY-AND-MEMORY-AWARE-OPTIMIZATION
   ```

2. **Double-click `Start-SentinelAI.bat`** (or run `.\Start-SentinelAI.bat` in PowerShell).
   This automatically:
   - Creates `Backend/sentinelai/.env` with a fresh `SECRET_KEY`, `FERNET_ENCRYPTION_KEY`, and empty API key placeholders (if `.env` does not exist yet).
   - Installs `Frontend/node_modules` if missing.
   - Runs Django database migrations (`manage.py migrate`).
   - Seeds initial sample logs and memory entries (`manage.py seed_memory`) if no users exist yet.
   - Starts the Django backend (`http://localhost:8000`) and Vite frontend (`http://localhost:5173`).
   - Opens `http://localhost:5173/` in your browser.

3. **Set an Admin password (if seeded automatically):**
   - `manage.py seed_memory` creates `admin@sentinelai.com` with a random password unless `SEED_ADMIN_PASSWORD` is set in `Backend/sentinelai/.env`.
   - To set or reset it manually:
     ```powershell
     cd Backend/sentinelai
     python manage.py changepassword admin@sentinelai.com
     ```

4. **Add your LLM API key (optional, for live AI responses):**
   - Either paste your key into `Backend/sentinelai/.env` (`GEMINI_API_KEY=...`, `OPENAI_API_KEY=...`, `ANTHROPIC_API_KEY=...`, or `NVIDIA_API_KEY=...`) and restart the backend, **or**
   - Sign in as an Admin and register your provider + API key under **AI Applications** in the UI.
   - *(Without a live key, the gateway safely returns simulated mock responses for testing.)*

---

## Method 2: Manual Setup & Run

### 1. Backend (Django + DRF)

```powershell
cd Backend/sentinelai

# Create and activate a virtual environment (optional if already present)
python -m venv env
.\env\Scripts\Activate.ps1

# Install dependencies
pip install -r ..\requirements.txt

# Configure environment variables
Copy-Item .env.example .env
# Generate a Fernet key and paste it into FERNET_ENCRYPTION_KEY in .env:
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
# (Optional) Set SEED_ADMIN_PASSWORD in .env before seeding so you can log in as admin@sentinelai.com

# Run migrations and seed sample data
python manage.py migrate
python manage.py seed_memory

# Start the backend server
python manage.py runserver 8000
```

### 2. Frontend (React + Vite)

Open a second terminal:

```powershell
cd Frontend

# Install dependencies
npm install

# (Optional) Configure API base URL
Copy-Item .env.example .env

# Start the frontend dev server
npm run dev -- --port 5173
```

Open **http://localhost:5173/** in your browser.

---

## API Overview

Base URL: `http://localhost:8000`

| Prefix | App | Purpose |
| --- | --- | --- |
| `/admin/` | Django Admin | Built-in admin panel |
| `/api/auth/` | `accounts` | Registration, login, JWT token refresh, user profile |
| `/api/organizations/` | `organizations` | Organization configuration and policy rules |
| `/api/applications/` | `applications` | LLM provider apps and Fernet-encrypted API key management |
| `/api/gateway/` | `ai_gateway` | Prompt gateway, `/logs/`, `/memory/`, and `/threat-rules/` |
| `/api/dashboard/` | `dashboard` | Usage, threat, cache, and cost analytics |
| `/api/portal/` | `user_portal` | Assistants chat, saved responses, and documents |

---

## Verification Commands (Tests, Lint & Build)

- **Backend tests** (74 tests, mocked LLM providers — no external API keys required):
  ```powershell
  cd Backend/sentinelai
  python manage.py test
  ```
- **Frontend lint (`oxlint`) & production build**:
  ```powershell
  cd Frontend
  npm run lint
  npm run build
  ```

---

## Navigation Guide

### Governance (Admin & Manager)
- **Dashboard (`/dashboard`)**: Request totals, blocked threats, cache hit rate, cost savings, daily traffic, and provider usage.
- **Policies & Configs (`/organizations`)**: Organization security toggles, keyword/regex/length/PII policies, user assignment, and configurable `ThreatRule` management.
- **AI Applications (`/applications`)**: Register LLM providers and rotate Fernet-encrypted API keys.
- **Enterprise Memory (`/memory`)**: Inspect, verify, search, and seed semantic cache entries.
- **Gateway Tester (`/gateway`)**: Test prompts directly against the security pipeline with a live audit terminal.
- **Audit Logs (`/logs`)**: Filter by action, source (`LLM` vs `Cache`), or risk score, export CSV, and inspect decision traces.

### Workspace (All Authenticated Users)
- **AI Assistants (`/chat`)**: Domain-scoped assistants (`General`, `Finance`, `Legal`, `HR`, `Support`, `Technical`) with real-time **Inspection Log**.
- **Doc Generator (`/document-generator`)** & **My Documents (`/documents`)**: Generate templates, upload `.pdf`/`.docx`/`.txt`, and run AI document actions.
- **Saved Responses (`/saved-responses`)** & **Profile Settings (`/profile-settings`)**: Manage bookmarked replies, account details, and personal usage metrics.

---

## Additional Documentation & License

- [algorithms.md](algorithms.md) — Algorithms and optimization logic
- [implementation_plan.md](implementation_plan.md) — Architecture and implementation plan
- Licensed under the GNU General Public License v3.0 — see [LICENSE.txt](LICENSE.txt).
