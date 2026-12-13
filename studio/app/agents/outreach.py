"""Agent 06 — Outreach.

Drafts are personalised from verified evidence, then queued for founder approval. Nothing
is sent without an approved approval record. Compliance (CAN-SPAM): accurate From and
subject, the studio's physical postal address, a working one-click unsubscribe honoured
immediately and permanently, a suppression list checked at draft, approval and send time,
a daily cap and a cooling-off period per business.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from pydantic import BaseModel, Field

from ..auth import hash_token, new_portal_token, sign, unsign
from ..config import get_settings
from ..core import agent_run, audit, is_approved, on_approve, on_reject, request_approval
from ..db import get_setting, get_store, now_iso
from ..industries import industry
from ..integrations import claude, gmail
from ..integrations.website import domain_of

T = "studio_outreach"


class OutreachBlocked(RuntimeError):
    pass


def unsubscribe_url(prospect_id: str, email: str) -> str:
    tok = sign({"u": prospect_id, "e": email.lower()})
    return f"{get_settings().public_base_url}/u/{tok}"


def unsubscribe(token: str) -> dict | None:
    data = unsign(token)
    if not data:
        return None
    store = get_store()
    email = data["e"]
    if not store.list("studio_suppression", {"value": email}):
        store.insert("studio_suppression", {"value": email, "kind": "email", "reason": "unsubscribed",
                                            "prospect_id": data["u"]})
    p = store.get("studio_prospects", data["u"])
    if p:
        store.update("studio_prospects", p["id"], {"unsubscribed": True, "unsubscribed_at": now_iso()})
    for o in store.list(T, {"prospect_id": data["u"]}):
        if o["status"] in ("draft", "pending_approval", "approved"):
            store.update(T, o["id"], {"status": "suppressed"})
    audit("recipient", "outreach.unsubscribed", "studio_prospects", data["u"], {"email": email})
    return {"email": email}


def suppress(value: str, reason: str, actor: str) -> dict:
    store = get_store()
    value = value.strip().lower()
    for r in store.list("studio_suppression", {"value": value}):
        return r
    row = store.insert("studio_suppression", {"value": value, "kind": "domain" if "@" not in value else "email",
                                              "reason": reason})
    audit(actor, "suppression.added", "studio_suppression", row["id"], {"value": value})
    return row


def _suppressed(email: str) -> bool:
    store = get_store()
    email = email.lower()
    dom = email.split("@")[-1]
    return bool(store.list("studio_suppression", {"value": [email, dom]}))


def compliance_problems(p: dict, to_email: str | None, *, at_send: bool = False) -> list[str]:
    s = get_settings()
    problems = []
    if not s.studio_postal_address:
        problems.append("Set STUDIO_POSTAL_ADDRESS — commercial email must include a physical postal address.")
    if not to_email:
        problems.append("No public business email for this prospect.")
    elif _suppressed(to_email):
        problems.append("Recipient is on the suppression list.")
    if p.get("unsubscribed"):
        problems.append("Business has unsubscribed.")
    if at_send:
        cap = int(get_setting("outreach_daily_cap", 20))
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        sent_today = sum(1 for o in get_store().list(T, {"status": "sent"}) if (o.get("sent_at") or "")[:10] == today)
        if sent_today >= cap:
            problems.append(f"Daily outreach cap reached ({cap}).")
    return problems


def _recent_contact(prospect_id: str, days: int) -> dict | None:
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    for o in get_store().list(T, {"prospect_id": prospect_id, "status": "sent"}):
        if (o.get("sent_at") or "") >= cutoff:
            return o
    return None


class Draft(BaseModel):
    subject: str = Field(description="Plain, accurate subject line; no 'Re:' or 'Fwd:'; under 60 characters")
    observation: str = Field(description="One specific sentence about the business, based only on a listed fact")
    observation_source: str = Field(description="The source URL of the fact used")
    body: str = Field(description="The email body without greeting sign-off footer; under 140 words")


def _price_line(pkg: dict | None) -> str:
    if not pkg:
        return ""
    unit = "/month" if pkg.get("billing") == "monthly" else ""
    return f"{pkg['name']} package: ${float(pkg['price_usd']):,.0f}{unit} for a {pkg['duration_seconds']}-second animation."


def _template_draft(p: dict, concept: dict, pkg: dict | None) -> Draft:
    ev = p.get("evidence") or {}
    if ev.get("promotions"):
        pr = ev["promotions"][0]
        obs, src = f"I saw you're promoting “{pr['text'][:90]}” on your website.", pr["source"]
    elif ev.get("reachable") and not ev.get("video"):
        obs, src = "I noticed your website doesn't have any video yet.", ev.get("final_url", p.get("website", ""))
    else:
        obs, src = f"I came across {p['business_name']} while looking at local {industry(p.get('industry', ''))['label'].lower()}.", (p.get("source_urls") or [""])[0]
    c = concept["concepts"][concept.get("selected_index", 0)]
    body = (f"{obs} We make short animated commercials for local businesses, and I sketched an idea for you:\n\n"
            f"“{c['title']}” — {c['logline']}\n\n{_price_line(pkg)}\n\n"
            f"I put a private preview of the concept here: {{preview_url}}\n\n"
            f"Would it be useful if I sent over a short script for it? Just reply to this email.")
    return Draft(subject=f"An animated ad idea for {p['business_name']}"[:60], observation=obs,
                 observation_source=src, body=body)


def footer(prospect_id: str, email: str) -> str:
    s = get_settings()
    return (f"\n\n—\n{s.studio_name}\n{s.studio_postal_address}\n"
            f"You're receiving this one-off note because your business email is listed publicly on your website. "
            f"Not interested? Unsubscribe: {unsubscribe_url(prospect_id, email)}")


def draft_outreach(prospect_id: str, concept_id: str | None = None, actor: str = "director",
                   kind: str = "initial") -> dict:
    store = get_store()
    p = store.get("studio_prospects", prospect_id)
    if not p:
        raise KeyError(prospect_id)
    problems = compliance_problems(p, p.get("email"))
    cooling = int(get_setting("outreach_cooling_days", 30))
    recent = _recent_contact(prospect_id, cooling)
    if kind == "initial" and recent:
        problems.append(f"Already contacted within {cooling} days.")
    if kind == "follow_up":
        sent = [o for o in store.list(T, {"prospect_id": prospect_id, "status": "sent"})]
        if not sent:
            problems.append("No initial email has been sent.")
        if len(sent) >= 1 + int(get_setting("outreach_max_follow_ups", 1)):
            problems.append("Follow-up limit reached.")
        if sent and sent[0].get("sent_at", "") > (datetime.now(timezone.utc) - timedelta(days=5)).isoformat():
            problems.append("Wait at least 5 days before following up.")
    if problems:
        raise OutreachBlocked("; ".join(problems))

    concepts = store.list("studio_concepts", {"prospect_id": prospect_id})
    concept = store.get("studio_concepts", concept_id) if concept_id else (concepts[0] if concepts else None)
    if not concept:
        raise OutreachBlocked("Create concepts for this prospect first.")
    pkg = store.get("studio_packages", concept.get("recommended_package") or "growth")

    with agent_run("outreach", f"Draft {kind} email to {p['business_name']}", "studio_prospects", prospect_id) as run:
        if claude.available():
            from .leads import _facts
            c = concept["concepts"][concept.get("selected_index", 0)]
            d = claude.structured(
                Draft,
                system=("You write short, honest B2B cold emails for a small animation studio. One specific "
                        "observation drawn ONLY from the listed facts (cite its URL), one concept, the price, a "
                        "link placeholder {preview_url}, and a low-pressure question as the call to action. No "
                        "false urgency, no fake familiarity, no claims about results, no testimonials. Plain text."),
                prompt=f"Facts:\n{_facts(p)}\n\nConcept: {c['title']} — {c['logline']}\n{_price_line(pkg)}\n"
                       f"Email type: {kind}{' (brief, polite follow-up to an unanswered first email)' if kind == 'follow_up' else ''}.",
                what=f"outreach {p['business_name']}", run=run, max_tokens=2000)
            if d.subject.lower().startswith(("re:", "fwd:", "fw:")):
                d.subject = d.subject.split(":", 1)[1].strip()
        else:
            d = _template_draft(p, concept, pkg)
        preview_raw, preview_hash = new_portal_token()
        preview_url = f"{get_settings().public_base_url}/preview/{preview_raw}"
        body = d.body.replace("{preview_url}", preview_url)
        if preview_url not in body:
            body += f"\n\nPrivate preview: {preview_url}"
        body += footer(prospect_id, p["email"])
        row = store.insert(T, {
            "prospect_id": prospect_id, "concept_id": concept["id"], "kind": kind,
            "to_email": p["email"], "subject": d.subject, "body": body,
            "observation": d.observation, "observation_source": d.observation_source,
            "preview_token_hash": preview_hash, "status": "pending_approval",
            "generated_by": "claude" if claude.available() else "template",
        })
        appr = request_approval("external_outreach", f"Email to {p['business_name']}: {d.subject}",
                                entity=T, entity_id=row["id"], requested_by="outreach",
                                payload={"to": p["email"], "subject": d.subject})
        row = store.update(T, row["id"], {"approval_id": appr["id"]})
        run.output = {"outreach_id": row["id"]}
    return row


@on_approve("external_outreach")
def _approved(approval: dict, actor: str) -> dict:
    store = get_store()
    o = store.get(T, approval["entity_id"])
    if not o or o["status"] != "pending_approval":
        return {"skipped": True}
    store.update(T, o["id"], {"status": "approved", "approved_by": actor, "approved_at": now_iso()})
    p = store.get("studio_prospects", o["prospect_id"])
    if p and p.get("stage") in ("discovered", "qualified", "concept_created"):
        store.update("studio_prospects", p["id"], {"stage": "outreach_approved"})
    return {"status": "approved"}


@on_reject("external_outreach")
def _rejected(approval: dict, actor: str) -> dict:
    get_store().update(T, approval["entity_id"], {"status": "rejected"})
    return {"status": "rejected"}


def send(outreach_id: str, actor: str, mode: str = "gmail") -> dict:
    """mode='gmail' sends through the Gmail API; mode='manual' records that the founder sent it
    themselves (e.g. copied into their mail client)."""
    store = get_store()
    o = store.get(T, outreach_id)
    if not o:
        raise KeyError(outreach_id)
    if o["status"] != "approved" or not is_approved("external_outreach", outreach_id):
        raise OutreachBlocked("This message has not been approved by the founder.")
    p = store.get("studio_prospects", o["prospect_id"])
    problems = compliance_problems(p, o["to_email"], at_send=True)
    if problems:
        raise OutreachBlocked("; ".join(problems))
    with agent_run("outreach", f"Send email to {p['business_name']}", T, outreach_id) as run:
        provider_id = None
        if mode == "gmail":
            msg = gmail.build_message(o["to_email"], o["subject"], o["body"],
                                      unsubscribe_url(p["id"], o["to_email"]))
            provider_id = gmail.send(msg).get("id")
        o = store.update(T, outreach_id, {"status": "sent", "sent_at": now_iso(), "sent_by": actor,
                                          "send_mode": mode, "provider_message_id": provider_id})
        if p.get("stage") in ("discovered", "qualified", "concept_created", "outreach_approved"):
            store.update("studio_prospects", p["id"], {"stage": "contacted", "last_contacted_at": now_iso()})
        audit(actor, "outreach.sent", T, outreach_id, {"to_domain": domain_of(o["to_email"].split("@")[1]), "mode": mode})
        run.output = {"mode": mode}
    return o


def preview_for_token(raw: str) -> dict | None:
    store = get_store()
    h = hash_token(raw)
    for o in store.list(T, {"preview_token_hash": h}):
        c = store.get("studio_concepts", o["concept_id"])
        p = store.get("studio_prospects", o["prospect_id"])
        renders = [r for r in store.list("studio_renders", {"concept_id": c["id"]})
                   if r.get("status") == "succeeded" and r.get("watermarked_url")]
        return {"business_name": p["business_name"], "concepts": c["concepts"],
                "recommended_package": c.get("recommended_package"), "demo": c.get("demo"),
                "images": [r["watermarked_url"] for r in renders]}
    return None
