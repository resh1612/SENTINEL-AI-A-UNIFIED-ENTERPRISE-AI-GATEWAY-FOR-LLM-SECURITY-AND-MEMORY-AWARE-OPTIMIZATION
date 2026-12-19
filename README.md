# SentinelAI — Enterprise AI Security & Governance Gateway

SentinelAI is a full-stack AI gateway that sits between your users/applications and LLM providers (**OpenAI**, **Google Gemini**, **Anthropic Claude**, and **NVIDIA**). It enforces prompt threat scanning, organization policies, semantic memory caching, outbound response validation, and audit logging.

---

## Project Structure

```text
SENTINEL-AI/
├── Start-SentinelAI.bat        # One-click Windows launcher
├── Start-SentinelAI.ps1        # Startup automation (env, migrations, seed, servers)
├── sentinelai.ico              # Custom application icon
├── Backend/
│   ├── requirements.txt        # Python dependencies
│   └── sentinelai/
│       ├── .env.example        # Backend environment template (API key placeholders)
│       ├── manage.py
│       ├── accounts/           # Custom User model & SimpleJWT auth
│       ├── organizations/      # Organizations & Policy rules
│       ├── applications/       # Registered LLM apps & Fernet-encrypted API keys
│       ├── ai_gateway/         # Shared GatewayService, semantic cache, ThreatRule, LLMClient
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
   git clone https://github.com/resh1612/SENTINEL-AI.git
   cd SENTINEL-AI
   ```

2. **Double-click `Start-SentinelAI.bat`** (or run `.\Start-SentinelAI.bat` in PowerShell).
   This automatically:
   - Creates `Backend/sentinelai/.env` with a fresh `SECRET_KEY`, `FERNET_ENCRYPTION_KEY`, and empty API key placeholders (if `.env` does not exist yet).
   - Installs `Frontend/node_modules` if missing.
   - Runs Django database migrations (`manage.py migrate`).
   - Seeds initial sample logs and memory entries (`manage.py seed_memory`) if the database is empty.
   - Starts the Django backend (`http://localhost:8000`) and Vite frontend (`http://localhost:5173`).
   - Opens `http://localhost:5173/` in your browser.

3. **Add your LLM API key (optional, for live AI responses):**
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

## Verification Commands (Tests, Lint & Build)

- **Backend tests** (63 tests, mocked LLM providers — no external API keys required):
  ```powershell
  cd Backend/sentinelai
  python manage.py test
  ```
- **Frontend lint & production build**:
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
