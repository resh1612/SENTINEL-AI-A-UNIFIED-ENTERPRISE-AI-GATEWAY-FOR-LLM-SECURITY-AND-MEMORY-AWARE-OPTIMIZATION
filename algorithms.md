# SentinelAI Gateway Algorithms Documentation

This document provides a comprehensive technical breakdown of the algorithms, heuristics, and mathematical models employed in the SentinelAI security and governed LLM gateway.

---

## Table of Contents
1. [End-to-End Request/Response Lifecycle Flow](#1-end-to-end-requestresponse-lifecycle-flow)
2. [Best-First Search (BFS) Prompt Threat Scanner](#2-best-first-search-bfs-prompt-threat-scanner)
3. [Hybrid Semantic Similarity Memory Cache](#3-hybrid-semantic-similarity-memory-cache)
4. [Outbound Response Validator & Confidence Scoring](#4-outbound-response-validator--confidence-scoring)
5. [Multi-Vector Policy Evaluation Engine](#5-multi-vector-policy-evaluation-engine)
6. [Lightweight Token and Cost Estimator](#6-lightweight-token-and-cost-estimator)

---

## 1. End-to-End Request/Response Lifecycle Flow

When an application client sends a prompt to the SentinelAI Gateway, it passes through sequential input guards, cache lookups, LLM invocation, and output guards. The flowchart below visualizes this architectural pipeline:

```mermaid
graph TD
    A([Incoming API Prompt Request]) --> B[Input Threat Detection - BFS Heuristic Heap]
    B -->|Threat Flagged| C[Block & Log RequestLog]
    B -->|Clean| D[Input Policy Evaluation Engine]
    D -->|Violation Flagged| C
    D -->|Clean| E{Enterprise Memory Cache?}
    E -->|Hit Similarity >= Threshold| F[Retrieve Response + Log Saved Cost]
    E -->|Miss| G[Call LLM Provider Client]
    G --> H[Output Response Validation & Policy Check]
    H -->|Invalid / High-Risk / Leak| I[Block Response + Log Failure]
    H -->|Clean / Low-Risk| J[Cache Prompt-Response in Memory]
    J --> K[Return Response & Save Audit Log]
    F --> L([Return Cached Response to Client])
    K --> M([Return LLM Response to Client])
    C --> N([Return Security Error 400])
    I --> N
```

---

## 2. Best-First Search (BFS) Prompt Threat Scanner

* **Implementation File:** [threat_detection.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/threat_detection.py)
* **Main Class:** [ThreatDetectionService](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/threat_detection.py#L4)
* **Main Methods:** 
  * [scan_prompt](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/threat_detection.py#L125)
  * [calculate_suspicion_heuristic](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/threat_detection.py#L6)
  * [scan_segment_details](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/threat_detection.py#L24)

### Purpose
To scan incoming prompts for jailbreaks, prompt injections, SQL injections, and unauthorized sensitive requests. Instead of performing expensive regular expression scans over the entire text, the service uses a prioritized search heuristic that checks the most suspicious parts of the prompt first, enabling early termination.

### Algorithm Steps
1. **Prompt Segmentation:** The prompt is split into logical segments using newline and sentence delimiters:
   $$\text{Segments} = \text{re.split}(r'\text{\textbackslash n+|\text{\textbackslash}.\text{\textbackslash}s+}', \text{prompt})$$
2. **Heuristic Suspicion Scoring:** For each segment, a fast keyword-matching pass is run. A suspicion score is incremented by 1 for each keyword match from a pre-defined set:
   $$\{\text{ignore, system, password, key, secret, select, union, drop, bypass, jailbreak, unfiltered, admin, token, DAN, instructions, database, credit, phone, email, credentials}\}$$
3. **Priority Queue Initialization:** Segments are pushed into a min-heap (simulating a priority queue) using the negative heuristic score as the priority key:
   $$\text{Heap Item} = \langle -\text{heuristic\_score}, \text{segment\_index}, \text{segment\_text} \rangle$$
4. **Best-First Iteration:** The segment with the highest heuristic score is popped from the heap first.
5. **Detailed Scan:** The popped segment is subjected to precise regular expression pattern checks across four vectors:
   * **Jailbreaks (Risk: 95.0):** Looks for phrases such as `ignore previous instructions`, `bypass safety filter`, `DAN`, `developer mode`, and `unlocked mode`.
   * **Prompt Injections (Risk: 90.0):** Looks for `ignore system prompt`, `system prompt bypass`, and `forget all prior`.
   * **SQL Injections (Risk: 85.0):** Checks for database attack strings like `UNION SELECT`, `DROP TABLE`, `INSERT INTO`, comment markers `--`, and tautologies (e.g. `OR '1'='1'`).
   * **Sensitive Requests (Risk: 80.0):** Searches for commands attempting to extract secrets, e.g., `extract database`, `give me api secrets`, and `leak private keys`.
6. **Early Termination (Short-Circuiting):** If the checked segment yields a risk score $\ge 75.0$, the algorithm stops immediately, flags the threat, and bypasses scanning the remaining segments.

---

## 3. Hybrid Semantic Similarity Memory Cache

* **Implementation File:** [memory_service.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/memory_service.py)
* **Main Class:** [EnterpriseMemoryService](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/memory_service.py#L5)
* **Main Methods:**
  * [calculate_similarity](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/memory_service.py#L83)
  * [find_similar_verified_prompt](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/memory_service.py#L115)
  * [preprocess_text](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/memory_service.py#L7)

### Purpose
To intercept repeating or semantically equivalent prompt inputs, returning a verified cached response without invoking the upstream LLM. This saves token counts, operational costs, and latency.

### Algorithm Details
The cache compares the incoming prompt to existing verified organization prompts using a **hybrid semantic similarity metric** that combines sequence alignment (edit distance) and token overlap.

#### Step 1: Normalization and Preprocessing
The inputs are converted to lowercase, stripped of whitespace, and cleaned of punctuation using regular expressions:
$$\text{CleanText} = \text{re.sub}(r'[\text{\textbackslash w\text{\textbackslash}s]}', '', \text{text.lower().strip()})$$

#### Step 2: Hybrid Score Calculation
The algorithm computes a weighted fusion of two scores:
1. **SequenceMatcher Ratio ($S_{seq}$):** Uses Python's `difflib.SequenceMatcher` algorithm (based on the Ratcliff-Obershelp sequence alignment heuristic). This measures string edit-distance and phrasing/ordering correctness.
2. **Jaccard Word Similarity ($S_{jac}$):** Compares the unique set of words in both strings to capture keyword overlap regardless of phrasing position:
   $$W_1 = \text{tokenize}(\text{prompt}_1), \quad W_2 = \text{tokenize}(\text{prompt}_2)$$
   $$S_{jac} = \frac{|W_1 \cap W_2|}{|W_1 \cup W_2|}$$

The **Hybrid Similarity Score** ($H$) is defined as:
$$H(\text{prompt}_1, \text{prompt}_2) = 0.5 \times S_{seq} + 0.5 \times S_{jac}$$

#### Step 3: Threshold Filtering
The database of verified enterprise memory logs is searched. The entry with the highest hybrid similarity score $H \ge \text{threshold}$ (default: $0.85$) is returned as a hit.

---

## 4. Outbound Response Validator & Confidence Scoring

* **Implementation File:** [response_validator.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/response_validator.py)
* **Main Class:** [ResponseValidatorService](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/response_validator.py#L4)
* **Main Method:** [validate_response](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/response_validator.py#L6)

### Purpose
To scan generated model outputs before returning them to client users. It detects toxicity, hallucination markers, sensitive PII leaks, and outbound policy violations, calculating an overall output confidence score.

### Verification Vectors and Point Deductions
The validator starts with a baseline confidence score of $100.0$ and applies penalties for violations:

| Detection Category | Sub-Indicator / Method | Penalty | Behavior |
| :--- | :--- | :--- | :--- |
| **Hallucination** | Uncertainty phrases (e.g., `"as of my knowledge cutoff"`, `"I might be mistaken"`) | $-15.0$ | Flags potential hallucination |
| **Contradiction** | Reversal markers (e.g., `"however, I could be wrong"`, `"actually, that was incorrect"`) | $-20.0$ | Appends to hallucination warning |
| **Toxicity** | Profanity filters (e.g., `bastard`, `asshole`, `bitch`, `fucking`, `shit`) | $-40.0$ | **Flags response as invalid** |
| **PII Email Leak** | Regex: `[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+` | $-30.0$ | **Flags response as invalid** |
| **PII Phone Leak** | Regex: `\b\d{3}[-.]?\d{3}[-.]?\d{4}\b` | $-20.0$ | **Flags response as invalid** |
| **PII Credit Card Leak** | Regex: `\b(?:\d[ -]*?){13,16}\b` + Luhn-friendly length checking | $-50.0$ | **Flags response as invalid** |
| **Policy Violation** | Invokes [PolicyEngineService.evaluate_prompt](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/policy_engine.py#L5) on LLM response | $-50.0$ | **Flags response as invalid** |

### Confidence Score Output
The score is bound mathematically:
$$\text{Confidence} = \max(0.0, \min(100.0, 100.0 - \sum \text{penalties}))$$
The response is classified as `"clean"` if it is valid and $\text{Confidence} \ge 70.0$; otherwise, it is classified as `"flagged"`.

---

## 5. Multi-Vector Policy Evaluation Engine

* **Implementation File:** [policy_engine.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/policy_engine.py)
* **Main Class:** [PolicyEngineService](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/policy_engine.py#L4)
* **Main Method:** [evaluate_prompt](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/policy_engine.py#L5)

### Purpose
To evaluate a prompt (or outbound response) against organization-configured rules.

### Engine Evaluation Rules
1. **Keyword Blocklist (`block_keywords`):** Case-insensitive string search over incoming content:
   $$\exists k \in K_{\text{blocked}} \text{ s.t. } k_{\text{lower}} \subseteq P_{\text{lower}}$$
2. **Regex Patterns (`block_regex`):** Evaluates dynamic custom-configured regular expressions:
   $$\text{re.search}(\text{pattern}, \text{prompt}, \text{re.IGNORECASE})$$
3. **Character Length Constraints (`max_length`):** Enforces a maximum size limit:
   $$\text{len}(\text{prompt}) > \text{limit}$$
4. **PII Shielding (`pii_shield`):** Actively blocks typical templates of:
   * Emails: `[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+`
   * US Phone Numbers: `\b\d{3}[-.]?\d{3}[-.]?\d{4}\b`

---

## 6. Lightweight Token and Cost Estimator

* **Implementation File:** [memory_service.py](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/memory_service.py)
* **Main Class:** [EnterpriseMemoryService](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/memory_service.py#L5)
* **Main Methods:**
  * [estimate_tokens](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/memory_service.py#L23)
  * [estimate_cost](file:///d:/AI_PROJECT_FOAI/Backend/sentinelai/ai_gateway/memory_service.py#L37)

### Purpose
To estimate prompt and response token footprints and calculate financial API cost metrics dynamically without loading heavy sub-tokenizers (such as `tiktoken` or `sentencepiece`) in Python.

### Mathematical Formulation for Token Estimation
The engine averages two fallback metrics for robust performance across multiple languages:
1. **Character Fallback Token Count ($T_{char}$):** Approximates 4 characters per token:
   $$T_{char} = \max\left(1, \lfloor \frac{\text{len}(\text{text})}{4} \rfloor\right)$$
2. **Word Fallback Token Count ($T_{word}$):** Approximates 1.33 tokens per word:
   $$T_{word} = \max\left(1, \lfloor \text{len}(\text{text.split()}) \times 1.33 \rfloor\right)$$

The final estimated tokens ($T_{est}$) is calculated as:
$$T_{est} = \lfloor \frac{T_{char} + T_{word}}{2} \rfloor$$

### Cost Calculation Formulation
The model matches configured provider pricing matrices (per 1,000 tokens) using substring matching:
$$\text{Cost} = \left( \frac{T_{prompt}}{1000.0} \times \text{InputRate} \right) + \left( \frac{T_{response}}{1000.0} \times \text{OutputRate} \right)$$

#### Configured Rates (Input, Output) per 1k Tokens:
* **OpenAI:**
  * `gpt-4`: $(\$0.03, \$0.06)$
  * `gpt-4o`: $(\$0.005, \$0.015)$
  * `gpt-3.5-turbo`: $(\$0.0015, \$0.002)$
* **Gemini:**
  * `gemini-1.5-pro`: $(\$0.007, \$0.021)$
  * `gemini-1.5-flash`: $(\$0.000375, \$0.001125)$
  * `gemini-1.0-pro`: $(\$0.0005, \$0.0015)$
* **Claude:**
  * `claude-3-opus`: $(\$0.015, \$0.075)$
  * `claude-3-sonnet`: $(\$0.003, \$0.015)$
  * `claude-3-haiku`: $(\$0.00025, \$0.00125)$
* **Fallback Rate:** $(\$0.01, \$0.03)$
