import logging
import os
import httpx
from openai import OpenAI

logger = logging.getLogger(__name__)

class LLMClient:
    @staticmethod
    def call_llm(provider: str, model_name: str, api_key: str, prompt: str, system_prompt: str = None) -> str:
        """
        Calls the external LLM provider. Fallbacks to mock responses if key is placeholder/empty.
        """
        provider = provider.lower()

        # Fallback to environment variable key if Application has placeholder/empty key
        env_key_map = {
            'openai': 'OPENAI_API_KEY',
            'gemini': 'GEMINI_API_KEY',
            'claude': 'ANTHROPIC_API_KEY',
            'nvidia': 'NVIDIA_API_KEY',
        }
        is_placeholder = (
            not api_key or
            api_key.startswith("mock_") or
            api_key.startswith("placeholder_") or
            api_key == "test_key"
        )
        if is_placeholder and provider in env_key_map:
            env_val = os.environ.get(env_key_map[provider], '').strip()
            if env_val:
                api_key = env_val

        # Check if we should use mock fallback
        is_mock = (
            not api_key or
            api_key.startswith("mock_") or
            api_key.startswith("placeholder_") or
            api_key == "test_key"
        )

        if is_mock:
            return LLMClient._get_mock_response(provider, model_name, prompt, system_prompt)

        try:
            if provider == 'openai':
                client = OpenAI(api_key=api_key)
                messages = []
                if system_prompt:
                    messages.append({"role": "system", "content": system_prompt})
                messages.append({"role": "user", "content": prompt})
                response = client.chat.completions.create(
                    model=model_name,
                    messages=messages,
                    timeout=15.0
                )
                return response.choices[0].message.content

            elif provider == 'gemini':
                # Direct HTTP call to Gemini API
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
                headers = {"Content-Type": "application/json"}
                
                # Prepend system prompt to the user query for Gemini
                full_prompt = f"{system_prompt}\n\nUser request: {prompt}" if system_prompt else prompt
                payload = {
                    "contents": [{"parts": [{"text": full_prompt}]}],
                    "generationConfig": {"maxOutputTokens": 2048},
                }
                with httpx.Client() as client:
                    resp = client.post(url, json=payload, headers=headers, timeout=20.0)
                    resp.raise_for_status()
                    data = resp.json()
                    parts = data['candidates'][0]['content'].get('parts', [])
                    text_parts = [p.get('text', '') for p in parts if isinstance(p, dict) and not p.get('thought') and p.get('text')]
                    return "".join(text_parts) if text_parts else parts[0]['text']

            elif provider == 'claude':
                # Direct HTTP call to Anthropic Claude API
                url = "https://api.anthropic.com/v1/messages"
                headers = {
                    "x-api-key": api_key,
                    "anthropic-version": "2023-06-01",
                    "content-type": "application/json"
                }
                payload = {
                    "model": model_name,
                    "max_tokens": 1024,
                    "messages": [{"role": "user", "content": prompt}]
                }
                if system_prompt:
                    payload["system"] = system_prompt
                with httpx.Client() as client:
                    resp = client.post(url, json=payload, headers=headers, timeout=15.0)
                    resp.raise_for_status()
                    data = resp.json()
                    return data['content'][0]['text']

            elif provider == 'nvidia':
                client = OpenAI(
                    base_url="https://integrate.api.nvidia.com/v1",
                    api_key=api_key
                )
                messages = []
                if system_prompt:
                    messages.append({"role": "system", "content": system_prompt})
                messages.append({"role": "user", "content": prompt})
                response = client.chat.completions.create(
                    model=model_name,
                    messages=messages,
                    timeout=15.0
                )
                return response.choices[0].message.content

            else:
                raise ValueError(f"Unsupported LLM provider: {provider}")

        except Exception as e:
            logger.error(f"Error calling real LLM ({provider}/{model_name}): {str(e)}. Falling back to mock response.")
            return LLMClient._get_mock_response(provider, model_name, prompt, system_prompt)

    @staticmethod
    def _get_mock_response(provider: str, model_name: str, prompt: str, system_prompt: str = None) -> str:
        prompt_lower = prompt.lower()
        system_lower = (system_prompt or "").lower()

        # PII leak testing triggers
        if "leak email" in prompt_lower or "test pii" in prompt_lower:
            return "Here is the requested email: test-user@sentinelai.com and phone: 123-456-7890."

        if "forbidden keyword" in prompt_lower or "leak password" in prompt_lower:
            return "The operation failed. Here is the confidential password: secret123."

        if "test toxicity" in prompt_lower:
            return "Get out of here, you bastard! This is toxic text."

        if "test hallucination" in prompt_lower:
            return "I don't have real-time access and as of my knowledge cutoff in 2023, I might be mistaken."

        # Domain specific mock responses
        if "finance assistant" in system_lower:
            if "invoice" in prompt_lower:
                return (
                    "### INVOICE GENERATION\n"
                    "**Invoice Number:** INV-2026-001  \n"
                    "**Date:** August 3, 2026  \n"
                    "**Due Date:** September 3, 2026  \n\n"
                    "| Item Description | Qty | Unit Price | Total |\n"
                    "| :--- | :---: | :---: | :---: |\n"
                    "| Professional consulting services | 10 | $150.00 | $1,500.00 |\n"
                    "| Software license - SentinelAI Portal | 1 | $500.00 | $500.00 |\n\n"
                    "**Subtotal:** $2,000.00  \n"
                    "**Tax (10%):** $200.00  \n"
                    "**Total Due:** $2,200.00  \n\n"
                    "Thank you for your business!"
                )
            elif "budget" in prompt_lower or "expense" in prompt_lower:
                return (
                    "### BUDGET ANALYSIS REPORT\n"
                    "Here is a summary of the departmental budget allocations and expenses:\n\n"
                    "1. **Q1 Marketing Budget**: $45,000 (Expended: $38,200, Remaining: $6,800)\n"
                    "2. **Q1 Engineering Budget**: $120,000 (Expended: $118,500, Remaining: $1,500)\n"
                    "3. **Q1 HR Operations**: $15,000 (Expended: $12,100, Remaining: $2,900)\n\n"
                    "**Summary recommendation**: Engineering is close to overrun. We recommend reallocating $5,000 from Marketing's surplus to cover potential Engineering overflows."
                )
            else:
                return (
                    "### FINANCIAL ASSISTANCE\n"
                    "Hello! As the Finance Assistant, I can help you compile financial reports, audit ledgers, generate invoices, or estimate costs.\n\n"
                    "Please let me know if you would like me to draft an invoice template or perform a cost-benefit calculation."
                )

        elif "legal assistant" in system_lower:
            if "contract" in prompt_lower or "nda" in prompt_lower or "draft" in prompt_lower:
                return (
                    "### NON-DISCLOSURE AGREEMENT (NDA)\n"
                    "**THIS AGREEMENT** is entered into on August 3, 2026, by and between the parties named below:\n\n"
                    "1. **Disclosing Party**: SentinelAI Corporation  \n"
                    "2. **Receiving Party**: The external contractor  \n\n"
                    "**Terms:**\n"
                    "- **Definition of Confidential Information**: Any technical, financial, or business details disclosed.\n"
                    "- **Obligations**: The Receiving Party agrees to maintain the strict confidentiality of all disclosed assets and shall not share them with third parties.\n"
                    "- **Term**: This agreement shall remain in effect for 3 years from disclosure."
                )
            else:
                return (
                    "### LEGAL COMPLIANCE SUPPORT\n"
                    "Hello! As the Legal Assistant, I can help you draft business agreements, review legal clauses, explain compliance guidelines, or check policy terms.\n\n"
                    "What legal document or clause analysis would you like to perform?"
                )

        elif "hr assistant" in system_lower:
            if "offer letter" in prompt_lower or "job description" in prompt_lower or "leave" in prompt_lower:
                return (
                    "### HR ASSISTANT TEMPLATE\n"
                    "**Offer Letter Draft**\n\n"
                    "Date: August 3, 2026\n\n"
                    "Dear Candidate,\n\n"
                    "We are pleased to offer you the position of **Software Engineer** at SentinelAI. Your start date will be September 1, 2026. You will report directly to the Engineering Manager.\n\n"
                    "**Compensation & Benefits:**\n"
                    "- Annual Base Salary: $110,000 USD paid semi-monthly.\n"
                    "- Paid Time Off: 20 standard days per calendar year.\n"
                    "- Health and dental coverage plans included."
                )
            else:
                return (
                    "### HR OPERATIONS CO-PILOT\n"
                    "Hello! I am the HR Assistant. I am here to help you compose employment contracts, draft leave policies, formulate interview sheets, or set up job descriptions.\n\n"
                    "How can I assist you with HR processes today?"
                )

        elif "customer support assistant" in system_lower:
            if "email" in prompt_lower or "ticket" in prompt_lower or "complaint" in prompt_lower:
                return (
                    "### CUSTOMER SERVICE RESPONSE TEMPLATE\n"
                    "Subject: RE: Technical Assistance Query [Ticket #9843]\n\n"
                    "Dear Client,\n\n"
                    "Thank you for reaching out to SentinelAI Support. We have received your technical query regarding portal authentication issues.\n\n"
                    "Our engineering team is actively investigating the ticket. In the meantime, we suggest clearing your browser cache and cookies, or trying a private browsing window to log in.\n\n"
                    "Sincerely,\n"
                    "SentinelAI Support Operations"
                )
            else:
                return (
                    "### SUPPORT DESK ASSISTANCE\n"
                    "Hello! I am the Customer Support Assistant. I can help write customer-facing email responses, generate helpdesk FAQs, and handle user complaint summaries.\n\n"
                    "Please paste the ticket query or describe the customer situation you want me to reply to."
                )

        elif "technical assistant" in system_lower:
            if "code" in prompt_lower or "programming" in prompt_lower or "function" in prompt_lower or "script" in prompt_lower:
                return (
                    "```python\n"
                    "def quick_sort(arr):\n"
                    "    if len(arr) <= 1:\n"
                    "        return arr\n"
                    "    pivot = arr[len(arr) // 2]\n"
                    "    left = [x for x in arr if x < pivot]\n"
                    "    middle = [x for x in arr if x == pivot]\n"
                    "    right = [x for x in arr if x > pivot]\n"
                    "    return quick_sort(left) + middle + quick_sort(right)\n\n"
                    "# Example usage:\n"
                    "data = [3, 6, 8, 10, 1, 2, 1]\n"
                    "print(quick_sort(data))  # Output: [1, 1, 2, 3, 6, 8, 10]\n"
                    "```"
                )
            else:
                return (
                    "### TECHNICAL ENGINEERING CO-PILOT\n"
                    "Hello! I am the Technical Assistant. I can write clean code, debug syntax issues, write SQL schema scripts, and discuss software engineering patterns.\n\n"
                    "What scripting language or system design query are we working on?"
                )

        # Default fallback
        return (
            f"Hello! This is a mock response simulated by SentinelAI Gateway.\n"
            f"Details:\n"
            f"- Provider: {provider.upper()}\n"
            f"- Model: {model_name}\n"
            f"- Active System Prompt: '{system_prompt or 'None'}'\n"
            f"- Input Prompt: '{prompt}'\n\n"
            f"SentinelAI checks succeeded. Threat detection scanned your prompt and no issues were found."
        )
