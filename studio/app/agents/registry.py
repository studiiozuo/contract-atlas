"""The 16-agent workforce. `status` says honestly what each agent can do today."""
from __future__ import annotations

SALES_STAGES = [
    "discovered", "qualified", "concept_created", "outreach_approved", "contacted",
    "interested", "proposal_sent", "payment_received", "won", "lost",
]
SALES_STAGE_LABELS = {
    "discovered": "Discovered", "qualified": "Qualified", "concept_created": "Concept Created",
    "outreach_approved": "Outreach Approved", "contacted": "Contacted", "interested": "Interested",
    "proposal_sent": "Proposal Sent", "payment_received": "Payment Received", "won": "Won", "lost": "Lost",
}

PRODUCTION_STAGES = [
    "payment_verified", "onboarding", "script", "storyboard_approval", "asset_creation",
    "animation", "editing", "quality_control", "client_review", "delivery",
]
PRODUCTION_STAGE_LABELS = {
    "payment_verified": "Payment Verified", "onboarding": "Onboarding", "script": "Script",
    "storyboard_approval": "Storyboard Approval", "asset_creation": "Asset Creation",
    "animation": "Animation", "editing": "Editing", "quality_control": "Quality Control",
    "client_review": "Client Review", "delivery": "Delivery",
}

AGENTS = [
    {"code": "director", "num": 1, "name": "Studio Director", "phase": 1, "status": "automated",
     "does": "Runs the daily workflow, assigns work to agents, enforces budgets and approvals, reports to the founder."},
    {"code": "discovery", "num": 2, "name": "Business Discovery", "phase": 1, "status": "automated",
     "does": "Finds businesses via Google Places and Claude web research; imports CSVs; deduplicates.",
     "needs": ["google_places or claude"]},
    {"code": "lead_intel", "num": 3, "name": "Lead Intelligence", "phase": 1, "status": "automated",
     "does": "Reads each business's public website and scores it 0–100 on five evidence-based criteria."},
    {"code": "creative", "num": 4, "name": "Creative Opportunity", "phase": 2, "status": "automated",
     "does": "Writes three personalised animation concepts and recommends a package.",
     "needs": ["claude (industry playbooks without it)"]},
    {"code": "demo", "num": 5, "name": "Demo Studio", "phase": 2, "status": "automated",
     "does": "Writes a short script and three-frame storyboard; prepares watermarked concept-art jobs for approval."},
    {"code": "outreach", "num": 6, "name": "Outreach", "phase": 2, "status": "automated",
     "does": "Drafts compliant, personalised emails and queues them for founder approval.",
     "needs": ["gmail to send (copy-paste otherwise)"]},
    {"code": "sales", "num": 7, "name": "Sales Conversion", "phase": 2, "status": "automated",
     "does": "Drafts replies to inquiries, builds proposals with checkout links, escalates negotiations."},
    {"code": "onboarding", "num": 8, "name": "Customer Onboarding", "phase": 3, "status": "automated",
     "does": "Opens the customer portal after verified payment, collects assets and builds the creative brief."},
    {"code": "script", "num": 9, "name": "Scriptwriter", "phase": 3, "status": "automated",
     "does": "Writes duration-checked commercial scripts.", "needs": ["claude"]},
    {"code": "storyboard", "num": 10, "name": "Storyboard Director", "phase": 3, "status": "automated",
     "does": "Turns approved scripts into timed scenes with generation prompts; requires approval before rendering.",
     "needs": ["claude"]},
    {"code": "design", "num": 11, "name": "Character & Brand Designer", "phase": 4, "status": "manual",
     "does": "Keeps character reference sheets and consistency records; generation runs through Higgsfield/OpenArt manually."},
    {"code": "animation", "num": 12, "name": "Animation Production", "phase": 4, "status": "manual",
     "does": "Estimates scene costs, enforces project budgets, tracks attempts; renders are run via Higgsfield and registered back."},
    {"code": "post", "num": 13, "name": "Post-Production", "phase": 4, "status": "automated",
     "does": "FFmpeg assembly, subtitles, music/VO mix, loudness normalisation, logo, aspect-ratio exports."},
    {"code": "qa", "num": 14, "name": "Quality Assurance", "phase": 4, "status": "automated",
     "does": "Automated duration/audio/subtitle/permission checks plus a founder visual checklist."},
    {"code": "retention", "num": 15, "name": "Customer Retention", "phase": 5, "status": "automated",
     "does": "Handles delivery, revisions and portfolio permission; recommends follow-on work."},
    {"code": "finance", "num": 16, "name": "Financial Controller", "phase": 5, "status": "automated",
     "does": "Tracks revenue, costs, fees, margins, refunds and budgets; flags unprofitable projects."},
]


def agent(code: str) -> dict:
    for a in AGENTS:
        if a["code"] == code:
            return a
    raise KeyError(code)
