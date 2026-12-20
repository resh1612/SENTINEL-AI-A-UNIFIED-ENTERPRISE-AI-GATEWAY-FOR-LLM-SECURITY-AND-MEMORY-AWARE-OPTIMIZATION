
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

![System Architecture](docs/images/system_architecture.png)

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

![Login Page](docs/images/login.png)

#### Output 2 - Admin Dashboard Analytics

![Admin Dashboard](docs/images/dashboard.png)

#### Output 3 - Prompt Injection and Jailbreak Detection

![Threat Detection](docs/images/threat_detection.png)

#### Output 4 - Audit Logs and Request Monitoring

![Audit Logs](docs/images/audit_logs.png)

#### Output 5 - Automated Test Execution

![Test Results](docs/images/test_results.png)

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

7. Project Repository: https://github.com/resh1612/SENTINEL-AI

