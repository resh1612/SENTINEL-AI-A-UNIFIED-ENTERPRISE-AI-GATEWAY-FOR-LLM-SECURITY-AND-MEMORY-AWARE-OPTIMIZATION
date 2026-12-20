
# Sentinel AI: A Unified Enterprise AI Gateway for LLM Security and Memory-Aware Optimization

Sentinel AI is an enterprise AI gateway designed to secure Large Language Model (LLM) interactions, enforce organizational policies, and optimize API usage through verified semantic caching.

## About

Sentinel AI is designed to address security, governance, and operational efficiency challenges associated with enterprise LLM applications.

Traditional LLM integrations expose organizations to risks such as prompt injection, jailbreak attacks, sensitive data leakage, unauthorized access, and redundant API requests.

Sentinel AI acts as an intermediary between enterprise applications and LLM providers. It integrates threat detection, policy enforcement, response validation, enterprise memory, and centralized monitoring within a single gateway.

The system also uses semantic similarity to identify reusable responses, reducing unnecessary LLM API calls while maintaining security, relevance, and cache freshness.

## Features

- Prompt injection and jailbreak detection.
- Sensitive data leakage prevention.
- Organization-based access control.
- JWT-based user authentication.
- Configurable security policies and threat rules.
- Semantic caching and enterprise memory management.
- Multi-provider LLM integration.
- AI-generated response validation.
- Encrypted API key storage.
- Real-time dashboard analytics and audit logs.
- Dedicated AI assistants for different enterprise domains.
- Document generation and saved response management.
- Constraint satisfaction, heuristic search, and forward chaining algorithms.

## Requirements

- **Operating System:** Windows, Linux, or macOS.
- **Programming Language:** Python and JavaScript.
- **Backend Framework:** Django and Django REST Framework.
- **Frontend Framework:** React.js with Vite.
- **Database:** SQLite or a configured relational database supported by Django.
- **Authentication:** JSON Web Tokens (JWT).
- **Machine Learning and NLP:** NumPy, semantic embeddings, cosine similarity, and optional FastEmbed.
- **LLM Providers:** Google Gemini, OpenAI, Anthropic Claude, and NVIDIA.
- **Security:** Fernet encryption and role-based access control.
- **Development Environment:** Visual Studio Code.
- **Version Control:** Git and GitHub.
- **Additional Requirements:** Node.js, npm, pip, and configured environment variables.

## System Architecture

![System Architecture](img/system-architecture.jpg)

The system architecture consists of the following components:

1. User interface and authentication.
2. Enterprise AI gateway.
3. Threat detection and policy enforcement.
4. Constraint-based decision engine.
5. Enterprise memory and semantic caching.
6. LLM provider integration.
7. Response validation.
8. Audit logging and dashboard analytics.

## Output

#### Output 1 - User Authentication

![User authentication screen](img/Fig.%2010.1%20User%20authentication%20screen.jpeg)

#### Output 2 - Governance Dashboard Analytics

![Governance dashboard analytics](img/Fig.%2010.2%20Governance%20dashboard%20analytics.jpeg)

#### Output 3 - AI Assistant Blocks a Flagged Prompt (Risk Score 80)

![AI assistant blocks a flagged prompt](img/Fig.%2010.3%20AI%20assistant%20blocks%20a%20flagged%20prompt%20%28risk%20score%2080%29.jpeg)

#### Output 4 - Request Monitoring and Audit Logs

![Request monitoring and audit logs](img/Fig.%2010.4%20Request%20monitoring%20and%20audit%20logs.jpeg)

#### Output 5 - Successful AI Response

![Successful AI response](img/Fig.%2010.5%20Successful%20AI%20response.jpeg)

#### Output 6 - Enterprise Memory / Cache Hit

![Enterprise memory or cache hit](img/Fig.%2010.6%20Enterprise%20memory%20or%20cache%20hit.jpeg)

### Testing and Performance Metrics

| Metric | Result |
|---|---|
| Total Automated Test Cases | 64 |
| Passed Test Cases | 64 |
| Failed Test Cases | 0 |
| Test Success Rate | 100% |
| Test Execution Time | 164.109 seconds |
| Total Gateway Requests | 49 |
| Allowed Requests | 23 |
| Blocked Requests | 26 |
| Threat-Based Blocks | 16 |
| Policy-Based Blocks | 10 |
| Cache Hit Rate | 16.33% |
| LLM API Calls | 15 |
| Total Tokens | 2,137 |
| Estimated Cost Saved | $0.0278 |

The automated tests used mocked LLM providers where applicable. The 100% test success rate represents functional test performance and does not indicate general threat detection accuracy.

## Results and Impact

Sentinel AI demonstrates a unified approach to securing and optimizing enterprise LLM interactions.

The system successfully integrates authentication, threat detection, organizational policy enforcement, semantic caching, encrypted API key management, response validation, and request monitoring within a centralized platform.

All 64 automated backend test cases passed successfully with zero failures.

The observed application workload demonstrates the gateway's ability to block suspicious requests, reuse cached responses, monitor API consumption, and track estimated operational savings.

This project serves as a foundation for future developments in enterprise AI security, responsible AI governance, adversarial threat detection, and cost-efficient LLM deployment.

## Articles published / References

1. P. Jaiswal et al., "Analysis of LLMs Against Prompt Injection and Jailbreak Attacks," arXiv:2602.22242, 2026.

2. W. Hackett et al., "Bypassing LLM Guardrails: An Empirical Analysis of Evasion Attacks Against Prompt Injection and Jailbreak Detection Systems," arXiv:2504.11168, 2025.

3. S. Regmi and C. P. Pun, "GPT Semantic Cache: Reducing LLM Costs and Latency via Semantic Embedding Caching," arXiv:2411.05276, 2024.

4. M. Afiffy et al., "Enhancing Adversarial Resilience in Semantic Caching for Secure Retrieval Augmented Generation Systems," Scientific Reports, 2026.

5. Django Documentation: https://docs.djangoproject.com/

6. React Documentation: https://react.dev/

7. Project Repository: https://github.com/resh1612/SENTINEL-AI-A-UNIFIED-ENTERPRISE-AI-GATEWAY-FOR-LLM-SECURITY-AND-MEMORY-AWARE-OPTIMIZATION

### Documentation (Frameworks & Modules Used)

- **Backend (Python / Django)**
  - [Django Documentation](https://docs.djangoproject.com/) — Web framework, ORM, migrations, and management commands
  - [Django REST Framework](https://www.django-rest-framework.org/) — REST API views, serializers, routers, and permissions
  - [SimpleJWT](https://django-rest-framework-simplejwt.readthedocs.io/) — JWT authentication and token refresh
  - [Cryptography (Fernet)](https://cryptography.io/en/latest/fernet/) — Symmetric encryption for stored LLM API keys
  - [FastEmbed](https://qdrant.github.io/fastembed/) & [NumPy](https://numpy.org/doc/) — Text embeddings and semantic similarity search
  - [django-cors-headers](https://github.com/adamchainz/django-cors-headers) — Cross-origin resource sharing (CORS) headers
  - [OpenAI Python SDK](https://github.com/openai/openai-python) — LLM client integration
- **Frontend (JavaScript / React)**
  - [React Documentation](https://react.dev/) — UI components, hooks, and context state management
  - [Vite](https://vite.dev/guide/) — Development server and production build tool
  - [React Router](https://reactrouter.com/) — Client-side routing and role-based route protection
  - [Axios](https://axios-http.com/docs/intro) — HTTP client with JWT interceptors
  - [Oxlint](https://oxc.rs/docs/guide/usage/linter.html) — Frontend linting
- **Project Documentation**
  - [algorithms.md](algorithms.md) — Threat scoring, CSP, heuristic search, and caching algorithms
  - [implementation_plan.md](implementation_plan.md) — Architecture and implementation plan
  - [LICENSE.txt](LICENSE.txt) — GNU General Public License v3.0

