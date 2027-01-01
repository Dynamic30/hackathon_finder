# company/institute tier boost applied on top of the merit priority score

import re

EXCLUDED_PLATFORMS = {"devfolio", "devpost", "unstop", "hack2skill", "hackerearth"}

TIERS = {
    "flagship": {
        "Google": {"any": ["Google", "GDG", "GDGoC", "GDSC", "Solution Challenge"], "organizer_only": ["Google Cloud", "Gemini", "Gemma", "Firebase", "TechSprint", "Kaggle", "DeepMind"]},
        "Meta": {"any": ["Meta"], "organizer_only": ["Facebook", "Llama", "Meta Reality Labs", "Quest"]},
        "Microsoft": {"any": ["Microsoft", "Imagine Cup"], "organizer_only": ["Azure", "GitHub", "Copilot", "MLSA"]},
        "Amazon": {"any": ["Amazon", "HackOn"], "organizer_only": ["AWS", "Amazon Web Services", "Bedrock"]},
        "OpenAI": {"any": ["OpenAI"], "organizer_only": ["ChatGPT", "GPT"]},
        "Anthropic": {"any": ["Anthropic"], "organizer_only": ["Claude", "MCP"]},
        "NVIDIA": {"any": ["NVIDIA"], "organizer_only": ["CUDA", "Jetson"]},
    },
    "major": {
        "IBM": {"any": ["IBM"], "organizer_only": ["Qiskit", "Db2", "watsonx"]},
        "Intel": {"any": ["Intel", "Unnati"], "organizer_only": ["oneAPI"]},
        "Apple": {"any": ["Apple", "Swift Student Challenge"], "organizer_only": []},
        "Adobe": {"any": ["Adobe"], "organizer_only": []},
        "Oracle": {"any": ["Oracle"], "organizer_only": []},
        "Salesforce": {"any": ["Salesforce"], "organizer_only": []},
        "SAP": {"any": ["SAP"], "organizer_only": []},
        "Cisco": {"any": ["Cisco"], "organizer_only": []},
        "Qualcomm": {"any": ["Qualcomm"], "organizer_only": []},
        "AMD": {"any": ["AMD"], "organizer_only": []},
        "Samsung": {"any": ["Samsung"], "organizer_only": ["PRISM"]},
        "Flipkart": {"any": ["Flipkart", "GRiD"], "organizer_only": []},
        "Walmart": {"any": ["Walmart", "Sparkathon"], "organizer_only": []},
        "TCS": {"any": ["TCS", "CodeVita", "HackQuest", "YUVAi"], "organizer_only": []},
        "Tata": {"any": ["Tata", "Tata Imagination Challenge", "Tata Crucible"], "organizer_only": []},
        "Infosys": {"any": ["Infosys", "HackWithInfy"], "organizer_only": []},
        "Bajaj Finserv": {"any": ["Bajaj Finserv", "HackRx"], "organizer_only": []},
        "Goldman Sachs": {"any": ["Goldman Sachs"], "organizer_only": []},
        "Deloitte": {"any": ["Deloitte", "Hacksplosion"], "organizer_only": []},
        "HackerRank": {"any": ["HackerRank"], "organizer_only": []},
        "Cognizant": {"any": ["Cognizant"], "organizer_only": ["Technoverse"]},
        "EY": {"any": ["EY Techathon", "Ernst & Young"], "organizer_only": ["EY"]},
        "Accenture": {"any": ["Accenture"], "organizer_only": []},
        "American Express": {"any": ["American Express", "Amex", "CodeStreet"], "organizer_only": []},
        "Barclays": {"any": ["Barclays", "Hack-O-Hire"], "organizer_only": []},
        "JPMorgan": {"any": ["JPMorgan", "J.P. Morgan"], "organizer_only": []},
        "NPCI": {"any": ["NPCI", "DRUNIX", "Global Fintech Fest"], "organizer_only": []},
        "SBI": {"any": ["State Bank of India"], "organizer_only": ["SBI"]},
        "Public sector banks": {"any": ["PSB Hackathon", "NABARD", "SEBI TechSprint"], "organizer_only": []},
        "Schneider Electric": {"any": ["Schneider Electric", "Yuva Yodha"], "organizer_only": []},
        "LTTS": {"any": ["LTTS", "L&T Technology Services"], "organizer_only": []},
        "Atlassian": {"any": ["Atlassian", "Codegeist"], "organizer_only": []},
        "Snowflake": {"any": ["Snowflake"], "organizer_only": []},
        "Databricks": {"any": ["Databricks", "Bharat Bricks"], "organizer_only": []},
        "JetBrains": {"any": ["JetBrains"], "organizer_only": []},
        "PayPal": {"any": ["PayPal"], "organizer_only": []},
        "Mistral": {"any": [], "organizer_only": ["Mistral"]},
        "Razorpay": {"any": ["Razorpay"], "organizer_only": []},
        "Shell.ai": {"any": ["Shell.ai"], "organizer_only": []},
        "IndiaAI": {"any": ["IndiaAI Innovation", "BHASHINI"], "organizer_only": ["IndiaAI"]},
        "DoT 5G": {"any": ["5G Innovation Hackathon", "India Mobile Congress"], "organizer_only": []},
        "NASA Space Apps": {"any": ["NASA Space Apps"], "organizer_only": []},
        "ETHGlobal": {"any": ["ETHGlobal", "ETHOnline", "ETHMumbai"], "organizer_only": []},
        "Chainlink": {"any": ["Chainlink", "PL_Genesis", "Filecoin"], "organizer_only": []},
        "Smart India Hackathon": {"any": ["Smart India Hackathon", "SIH"], "organizer_only": ["AICTE", "Ministry of Education Innovation Cell"]},
        "ISRO": {"any": ["ISRO", "Bharatiya Antariksh Hackathon"], "organizer_only": []},
        "MeitY": {"any": ["MeitY"], "organizer_only": []},
        "ETHIndia": {"any": ["ETHIndia"], "organizer_only": []},
        "Inter IIT Tech Meet": {"any": ["Inter IIT Tech Meet"], "organizer_only": []},
    },
    "minor": {
        "Banks and consultancies": {"any": ["Mastercard", "HSBC", "PwC", "KPMG", "Capgemini", "Honeywell"], "organizer_only": []},
        "Indian startups": {"any": ["Meesho", "Swiggy", "Sarvam", "Freshworks", "Superteam"], "organizer_only": []},
        "Telecom and nasscom": {"any": ["Namma AI"], "organizer_only": ["nasscom", "Nokia", "Ericsson"]},
        "IIT": {"any": ["Techfest", "Shaastra", "Techkriti", "Kshitij", "Tryst", "Cognizance", "Apogee", "Megathon"], "organizer_only": ["IIT"]},
        "Hack Club": {"any": ["Hack Club"], "organizer_only": []},
        "MLH": {"any": ["MLH", "Major League Hacking"], "organizer_only": []},
        "Hackyard": {"any": ["Hackyard"], "organizer_only": []},
        "WeMakeDevs": {"any": ["WeMakeDevs"], "organizer_only": []},
    },
}

BOOSTS = {"flagship": 15, "major": 9, "minor": 4}
TIER_ORDER = ["flagship", "major", "minor"]
DISCOUNT_RE = re.compile(r"\b(on campus|student|club|chapter|ambassadors|GDGoC|GDSC)\b", re.IGNORECASE)


def get_organizer_tier(hackathon):
    organizer = getattr(hackathon, "organizer", None)
    tags = getattr(hackathon, "tags", None)
    title = getattr(hackathon, "title", None)

    def to_text(field):
        return " ".join(field) if isinstance(field, (list, tuple)) else str(field) if field else ""

    organizer_text = to_text(organizer)
    any_text = " ".join(to_text(f) for f in (organizer, tags, title) if f)

    for tier in TIER_ORDER:
        for aliases in TIERS[tier].values():
            for alias in aliases["any"]:
                match = re.search(rf"\b{re.escape(alias)}\b", any_text, re.IGNORECASE)
                if not match:
                    continue
                if match.group(0).strip().lower() in EXCLUDED_PLATFORMS:
                    return None, 0

                boost = BOOSTS[tier]
                if tier != "minor" and DISCOUNT_RE.search(any_text):
                    boost = BOOSTS[TIER_ORDER[TIER_ORDER.index(tier) + 1]]
                return tier, boost

            for alias in aliases["organizer_only"]:
                match = re.search(rf"\b{re.escape(alias)}\b", organizer_text, re.IGNORECASE)
                if not match:
                    continue
                if match.group(0).strip().lower() in EXCLUDED_PLATFORMS:
                    return None, 0

                boost = BOOSTS[tier]
                if tier != "minor" and DISCOUNT_RE.search(organizer_text):
                    boost = BOOSTS[TIER_ORDER[TIER_ORDER.index(tier) + 1]]
                return tier, boost

    return None, 0
