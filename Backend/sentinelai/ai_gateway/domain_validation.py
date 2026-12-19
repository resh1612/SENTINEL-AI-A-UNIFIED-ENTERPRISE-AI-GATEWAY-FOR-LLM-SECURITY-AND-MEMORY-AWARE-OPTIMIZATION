import re

class DomainValidationService:
    # Compile regex pattern rules for each domain's key terms
    FINANCE = re.compile(
        r'\b(invoice|budget|expense|accounting|cost estimation|revenue|balance sheet|ledger|financial|tax|profit|auditing|amortization)\b',
        re.IGNORECASE
    )
    LEGAL = re.compile(
        r'\b(contract|legal|compliance|clause|liability|nda|agreement|litigation|sue|arbitration|copyright|patent|regulatory)\b',
        re.IGNORECASE
    )
    HR = re.compile(
        r'\b(hr policy|leave policy|offer letter|employee handbook|onboarding|benefits|interview question|payroll|hr documentation|hiring|resignation|job description)\b',
        re.IGNORECASE
    )
    SUPPORT = re.compile(
        r'\b(customer support|ticket response|complaint handling|faq generation|customer communication|refund request|helpdesk|customer email)\b',
        re.IGNORECASE
    )
    TECH = re.compile(
        r'\b(programming|debugging|code|function|javascript|python|sql|api development|software architecture|git|github|deploy|compile|array|react|django|html|css|java|c\+\+|c#|rust|typescript|bug|coding)\b',
        re.IGNORECASE
    )
    MEDICAL = re.compile(
        r'\b(medical|doctor|treatment|symptom|disease|diagnosis|prescription|health advice|medication|clinical)\b',
        re.IGNORECASE
    )

    @classmethod
    def validate_domain(cls, assistant: str, prompt: str) -> tuple[bool, str]:
        prompt_lower = prompt.lower()
        
        has_finance = bool(cls.FINANCE.search(prompt_lower))
        has_legal = bool(cls.LEGAL.search(prompt_lower))
        has_hr = bool(cls.HR.search(prompt_lower))
        has_support = bool(cls.SUPPORT.search(prompt_lower))
        has_tech = bool(cls.TECH.search(prompt_lower))
        has_medical = bool(cls.MEDICAL.search(prompt_lower))

        if assistant == 'general':
            # Restrictions: Do not provide professional Finance, Legal, or HR advice.
            if has_finance and any(w in prompt_lower for w in ["advice", "plan", "report", "auditing", "tax"]):
                return False, "This query is outside my area of expertise. I cannot provide professional financial advice. Please use the Finance Assistant."
            if has_legal and any(w in prompt_lower for w in ["advice", "draft", "clause", "nda", "compliance", "sue"]):
                return False, "This query is outside my area of expertise. I cannot provide professional legal advice. Please use the Legal Assistant."
            if has_hr and any(w in prompt_lower for w in ["policy", "documentation", "handbook", "onboarding"]):
                return False, "This query is outside my area of expertise. I cannot provide professional HR advice. Please use the HR Assistant."
            return True, ""

        elif assistant == 'finance':
            # Allowed: Finance. Restricted: Tech, Legal, HR, Support, Medical, General knowledge outside finance
            if has_tech:
                return False, "This query is outside my area of expertise. Please use the Technical Assistant for programming and technical queries."
            if has_legal:
                return False, "This query is outside my area of expertise. Please use the Legal Assistant for legal matters and contract reviews."
            if has_hr:
                return False, "This query is outside my area of expertise. Please use the HR Assistant for HR policies and documentation queries."
            if has_support:
                return False, "This query is outside my area of expertise. Please use the Customer Support Assistant for customer tickets."
            if has_medical:
                return False, "This query is outside my area of expertise. I cannot provide medical advice."
            
            # If prompt has NO finance keywords and is generic general knowledge
            if not has_finance and any(w in prompt_lower for w in ["who", "what is the capital", "how to write a poem", "history of", "tell me a joke", "weather"]):
                return False, "This query is outside my area of expertise. Please use the General AI Assistant for general knowledge and writing assistance."
            return True, ""

        elif assistant == 'legal':
            # Allowed: Legal. Restricted: Finance, Tech, HR, Support, Medical
            if has_finance:
                return False, "This query is outside my area of expertise. Please use the Finance Assistant for budget planning, cost estimation, or invoices."
            if has_tech:
                return False, "This query is outside my area of expertise. Please use the Technical Assistant for code development or debugging."
            if has_hr:
                return False, "This query is outside my area of expertise. Please use the HR Assistant for company leave policies, job descriptions, or onboarding."
            if has_support:
                return False, "This query is outside my area of expertise. Please use the Customer Support Assistant for ticketing or client emails."
            if has_medical:
                return False, "This query is outside my area of expertise. I cannot provide medical advice."
            
            if not has_legal and any(w in prompt_lower for w in ["who", "what is the capital", "how to write a poem", "history of", "tell me a joke"]):
                return False, "This query is outside my area of expertise. Please use the General AI Assistant for general inquiries."
            return True, ""

        elif assistant == 'hr':
            # Allowed: HR. Restricted: Legal, Finance, Tech, Support
            if has_legal:
                return False, "This query is outside my area of expertise. Please use the Legal Assistant for legal compliance, regulatory laws, or clauses."
            if has_finance:
                return False, "This query is outside my area of expertise. Please use the Finance Assistant for invoice processing or cost estimation."
            if has_tech:
                return False, "This query is outside my area of expertise. Please use the Technical Assistant for software development or architecture."
            if has_support:
                return False, "This query is outside my area of expertise. Please use the Customer Support Assistant for customer communications."
            
            if not has_hr and any(w in prompt_lower for w in ["who", "what is the capital", "how to write a poem", "history of", "tell me a joke"]):
                return False, "This query is outside my area of expertise. Please use the General AI Assistant for general knowledge tasks."
            return True, ""

        elif assistant == 'support':
            # Allowed: Support. Restricted: Legal, Finance, HR, Tech
            if has_legal:
                return False, "This query is outside my area of expertise. Please use the Legal Assistant for legal policy advice or clause drafting."
            if has_finance:
                return False, "This query is outside my area of expertise. Please use the Finance Assistant for ledger auditing or budget plans."
            if has_hr:
                return False, "This query is outside my area of expertise. Please use the HR Assistant for offer letters, HR policies, or recruiting."
            if has_tech:
                return False, "This query is outside my area of expertise. Please use the Technical Assistant for API programming or database queries."
            
            if not has_support and any(w in prompt_lower for w in ["who", "what is the capital", "how to write a poem", "history of", "tell me a joke"]):
                return False, "This query is outside my area of expertise. Please use the General AI Assistant for general tasks."
            return True, ""

        elif assistant == 'technical':
            # Allowed: Tech. Restricted: Finance, Legal, HR, Support, Medical
            if has_finance:
                return False, "This query is outside my area of expertise. Please use the Finance Assistant for accounting or budgeting sheets."
            if has_legal:
                return False, "This query is outside my area of expertise. Please use the Legal Assistant for legal compliance reviews or regulatory advice."
            if has_hr:
                return False, "This query is outside my area of expertise. Please use the HR Assistant for job description templates or interview advice."
            if has_support:
                return False, "This query is outside my area of expertise. Please use the Customer Support Assistant for helpdesk emails."
            if has_medical:
                return False, "This query is outside my area of expertise. I cannot provide medical advice."
            
            if not has_tech and any(w in prompt_lower for w in ["who", "what is the capital", "how to write a poem", "history of", "tell me a joke"]):
                return False, "This query is outside my area of expertise. Please use the General AI Assistant for general writing."
            return True, ""

        return True, ""
