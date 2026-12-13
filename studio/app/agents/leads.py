"""Agents 02–05: Business Discovery, Lead Intelligence, Creative Opportunity, Demo Studio."""
from __future__ import annotations

import csv
import io
import re
from datetime import datetime, timezone

from pydantic import BaseModel, Field

from ..core import agent_run, audit, record_ledger, request_approval
from ..db import get_setting, get_store, now_iso
from ..industries import INDUSTRIES, industry
from ..integrations import claude, places
from ..integrations.website import UnsafeUrl, analyze, domain_of, normalize_url

T = "studio_prospects"


# ─── Deduplication ─────────────────────────────────────────────────────────
def _norm(s: str | None) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def dedupe_key(p: dict) -> str:
    if p.get("website"):
        try:
            return "d:" + domain_of(p["website"])
        except UnsafeUrl:
            pass
    if p.get("place_id"):
        return "p:" + p["place_id"]
    return "n:" + _norm(p.get("business_name")) + "|" + _norm(p.get("city"))


def find_duplicate(p: dict) -> dict | None:
    key = dedupe_key(p)
    for row in get_store().list(T, {"dedupe_key": key}):
        return row
    return None


def upsert_prospect(p: dict, actor: str) -> tuple[dict, bool]:
    """Insert, or merge into an existing record. Returns (row, created)."""
    store = get_store()
    p = {k: v for k, v in p.items() if v not in (None, "", [])}
    p["dedupe_key"] = dedupe_key(p)
    existing = find_duplicate(p)
    if existing:
        merged_sources = sorted(set(existing.get("source_urls", [])) | set(p.get("source_urls", [])))
        patch = {k: v for k, v in p.items() if not existing.get(k)}
        patch["source_urls"] = merged_sources
        return store.update(T, existing["id"], patch), False
    p.setdefault("stage", "discovered")
    p.setdefault("discovered_at", now_iso())
    p.setdefault("source_urls", [])
    row = store.insert(T, p)
    audit(actor, "prospect.created", T, row["id"], {"name": row.get("business_name"), "source": row.get("source")})
    return row, True


def is_suppressed(email: str | None = None, domain: str | None = None) -> bool:
    store = get_store()
    if email and store.list("studio_suppression", {"value": email.lower()}):
        return True
    if domain and store.list("studio_suppression", {"value": domain.lower()}):
        return True
    return False


# ─── Agent 02 — Business Discovery ─────────────────────────────────────────
def discover_places(industry_key: str, location: str, limit: int = 20, actor: str = "director") -> dict:
    ind = industry(industry_key)
    created = merged = 0
    with agent_run("discovery", f"Places search: {ind['label']} in {location}", "industry", industry_key) as run:
        found: list[dict] = []
        for q in ind["queries"]:
            if len(found) >= limit:
                break
            results = places.text_search(f"{q} in {location}", max_results=min(20, limit - len(found)))
            cost = places.cost_per_request()
            run.add_cost(cost)
            record_ledger("cost_leads", cost, description=f"Places search '{q} in {location}'",
                          source="google_places", estimated=True)
            found += results
        for pl in found[:limit]:
            if pl.get("businessStatus") and pl["businessStatus"] != "OPERATIONAL":
                continue  # closed businesses are not prospects
            row, new = upsert_prospect({
                "business_name": (pl.get("displayName") or {}).get("text"),
                "industry": industry_key, "website": pl.get("websiteUri"),
                "phone": pl.get("nationalPhoneNumber"), "address": pl.get("formattedAddress"),
                "location_query": location, "place_id": pl.get("id"),
                "places_status": pl.get("businessStatus"), "review_count": pl.get("userRatingCount"),
                "source": "google_places", "source_urls": [u for u in [pl.get("googleMapsUri")] if u],
            }, actor)
            created += new
            merged += not new
        run.output = {"found": len(found), "created": created, "merged": merged}
    return {"found": len(found), "created": created, "merged": merged}


class _ResearchedBusiness(BaseModel):
    business_name: str
    website: str | None = None
    city: str | None = None
    source_url: str = Field(description="The page where this business was found")
    observation: str | None = None


def discover_research(industry_key: str, location: str, limit: int = 15, actor: str = "director") -> dict:
    """Claude + web search. A business is kept only if its source URL was actually returned
    by the search tool in this run — the model cannot add a business it did not find."""
    ind = industry(industry_key)
    with agent_run("discovery", f"Web research: {ind['label']} in {location}", "industry", industry_key) as run:
        data, urls = claude.research_json(
            system=("You research small local businesses for a B2B animation studio. Use web search. Report only "
                    "businesses you actually found in search results, with the exact URL where you found each. "
                    "Never guess websites, emails or phone numbers. Return JSON only."),
            prompt=(f"Find up to {limit} independently owned {ind['label'].lower()} in {location} that are actively "
                    f"operating. Prefer ones running promotions or launching something new. Return a JSON array of "
                    f'objects: {{"business_name","website","city","source_url","observation"}}. '
                    f"'observation' is one factual sentence from the source, or null."),
            what=f"discovery {industry_key} {location}", run=run)
        kept = created = 0
        seen = set(urls)
        for item in (data if isinstance(data, list) else [])[:limit]:
            try:
                b = _ResearchedBusiness.model_validate(item)
            except Exception:
                continue
            if b.source_url not in seen and (not b.website or not any(domain_of(b.website) in u for u in seen)):
                continue  # not grounded in this run's search results
            kept += 1
            row, new = upsert_prospect({
                "business_name": b.business_name, "industry": industry_key, "website": b.website,
                "city": b.city, "location_query": location, "source": "web_research",
                "source_urls": [b.source_url], "research_note": b.observation,
            }, actor)
            created += new
        run.output = {"returned": len(data) if isinstance(data, list) else 0, "grounded": kept, "created": created}
    return run.output


CSV_FIELDS = ["business_name", "industry", "website", "email", "phone", "address", "city", "region", "source_url"]


def import_csv(text: str, actor: str) -> dict:
    created = merged = skipped = 0
    with agent_run("discovery", "CSV import") as run:
        for rec in csv.DictReader(io.StringIO(text)):
            rec = {k.strip().lower(): (v or "").strip() for k, v in rec.items() if k}
            if not rec.get("business_name"):
                skipped += 1
                continue
            ind = rec.get("industry", "").lower().replace(" ", "_")
            row, new = upsert_prospect({
                "business_name": rec["business_name"], "industry": ind if ind in INDUSTRIES else (ind or "other"),
                "website": rec.get("website"), "email": rec.get("email"), "phone": rec.get("phone"),
                "address": rec.get("address"), "city": rec.get("city"), "region": rec.get("region"),
                "source": "csv_import", "source_urls": [rec["source_url"]] if rec.get("source_url") else [],
            }, actor)
            created += new
            merged += not new
        run.output = {"created": created, "merged": merged, "skipped": skipped}
    return run.output


# ─── Agent 03 — Lead Intelligence (scoring) ────────────────────────────────
def score(prospect: dict, evidence: dict | None) -> dict:
    """Deterministic 0–100 score. Missing evidence earns 0 points and is listed as missing,
    never assumed. Returns {total, criteria:{name:{points,max,evidence[],missing[]}}}."""
    ev = evidence or {}
    reachable = bool(ev.get("reachable"))
    year = datetime.now(timezone.utc).year
    crit: dict[str, dict] = {}

    def c(name, mx):
        crit[name] = {"points": 0, "max": mx, "evidence": [], "missing": []}
        return crit[name]

    # Visual marketing opportunity (25)
    v = c("visual_opportunity", 25)
    if reachable:
        if not ev.get("video"):
            v["points"] = 25
            v["evidence"].append(f"No video found on {len(ev.get('pages', []))} page(s) checked")
        elif len(ev["video"]) <= 1:
            v["points"] = 12
            v["evidence"].append("Only one video embed found")
        else:
            v["points"] = 5
            v["evidence"].append(f"{len(ev['video'])} video signals already on site")
    else:
        v["missing"].append("Website not readable — video presence unknown")

    # Apparent business activity (20)
    a = c("business_activity", 20)
    if reachable:
        a["points"] += 8
        a["evidence"].append("Website online")
        if ev.get("copyright_year") and ev["copyright_year"] >= year - 1:
            a["points"] += 4
            a["evidence"].append(f"Site updated for {ev['copyright_year']}")
    else:
        a["missing"].append("Website not readable")
    if prospect.get("places_status") == "OPERATIONAL":
        a["points"] += 4
        a["evidence"].append("Listed as operational on Google")
    rc = prospect.get("review_count")
    if isinstance(rc, (int, float)) and rc >= 10:
        a["points"] += 4
        a["evidence"].append(f"{int(rc)} public reviews")
    elif rc is None:
        a["missing"].append("Review count unknown")

    # Product/service suitability (20)
    s = c("suitability", 20)
    ind = prospect.get("industry")
    if ind in INDUSTRIES:
        s["points"] = INDUSTRIES[ind]["suitability"]
        s["evidence"].append(f"{INDUSTRIES[ind]['label']} — strong fit for explainer/promo animation")
    else:
        s["missing"].append("Industry not classified")

    # Evidence of marketing investment (20)
    m = c("marketing_investment", 20)
    socials = list((ev.get("social") or {}).keys())
    if socials:
        m["points"] += min(8, 2 * len(socials))
        m["evidence"].append("Active on " + ", ".join(socials))
    if ev.get("pixels"):
        m["points"] += 6
        m["evidence"].append("Ad tracking installed: " + ", ".join(p["name"] for p in ev["pixels"]))
    if ev.get("promotions"):
        m["points"] += 6
        m["evidence"].append(f"Advertises promotions (“{ev['promotions'][0]['text'][:80]}”)")
    if not reachable:
        m["missing"].append("Website not readable")

    # Contact availability (15)
    k = c("contact_availability", 15)
    emails = ev.get("emails") or []
    if emails or prospect.get("email"):
        k["points"] += 8
        k["evidence"].append("Public business email found")
    else:
        k["missing"].append("No public email found")
    if ev.get("phones") or prospect.get("phone"):
        k["points"] += 4
        k["evidence"].append("Public phone number")
    if ev.get("has_contact_form"):
        k["points"] += 3
        k["evidence"].append("Contact form on site")

    total = sum(x["points"] for x in crit.values())
    return {"total": total, "criteria": crit, "scored_at": now_iso()}


def qualify_threshold() -> int:
    return int(get_setting("qualify_threshold", 60))


def enrich_and_score(prospect_id: str, actor: str = "director") -> dict:
    store = get_store()
    p = store.get(T, prospect_id)
    if not p:
        raise KeyError(prospect_id)
    with agent_run("lead_intel", f"Score {p.get('business_name')}", T, prospect_id) as run:
        evidence = None
        if p.get("website"):
            try:
                evidence = analyze(p["website"])
            except UnsafeUrl as e:
                evidence = {"reachable": False, "error": str(e)}
        result = score(p, evidence)
        patch = {"evidence": evidence, "score": result["total"], "score_breakdown": result,
                 "qualified": result["total"] >= qualify_threshold()}
        # Contact details come only from the business's own public pages.
        if evidence and evidence.get("emails") and not p.get("email"):
            best = sorted(evidence["emails"], key=lambda e: not e["same_domain"])[0]
            patch["email"], patch["email_source"] = best["value"], best["source"]
        if evidence and evidence.get("phones") and not p.get("phone"):
            patch["phone"], patch["phone_source"] = evidence["phones"][0]["value"], evidence["phones"][0]["source"]
        if evidence and evidence.get("reachable"):
            patch["source_urls"] = sorted(set(p.get("source_urls", [])) | set(evidence.get("pages", [])))
        if patch["qualified"] and p.get("stage") == "discovered":
            patch["stage"] = "qualified"
        p = store.update(T, prospect_id, patch)
        run.output = {"score": result["total"], "qualified": patch["qualified"]}
    return p


# ─── Agent 04 — Creative Opportunity ───────────────────────────────────────
class Concept(BaseModel):
    title: str
    logline: str = Field(description="One sentence describing the commercial")
    hook: str = Field(description="The first 3 seconds")
    visual_style: str
    why_it_fits: str = Field(description="Tie to a verified fact about the business, citing it")


class ConceptSet(BaseModel):
    concepts: list[Concept] = Field(min_length=3, max_length=3)
    recommended_package: str = Field(description="One of: starter, growth, premium, monthly")
    recommendation_reason: str


def _facts(p: dict) -> str:
    ev = p.get("evidence") or {}
    lines = [f"Business: {p.get('business_name')}", f"Industry: {industry(p.get('industry', ''))['label']}"]
    if p.get("city") or p.get("address"):
        lines.append(f"Location: {p.get('city') or p.get('address')}")
    if ev.get("title"):
        lines.append(f"Website title: {ev['title']} (source: {ev.get('final_url')})")
    if ev.get("description"):
        lines.append(f"Website description: {ev['description']} (source: {ev.get('final_url')})")
    for pr in ev.get("promotions", [])[:3]:
        lines.append(f"Promotion on site: “{pr['text']}” (source: {pr['source']})")
    if ev.get("reachable"):
        lines.append("Video on website: " + ("none found" if not ev.get("video") else f"{len(ev['video'])} signal(s)"))
        if ev.get("social"):
            lines.append("Social channels: " + ", ".join(ev["social"].keys()))
    if p.get("research_note"):
        lines.append(f"Research note: {p['research_note']} (source: {(p.get('source_urls') or [''])[0]})")
    return "\n".join(lines)


def create_concepts(prospect_id: str, actor: str = "director") -> dict:
    store = get_store()
    p = store.get(T, prospect_id)
    if not p:
        raise KeyError(prospect_id)
    ind = industry(p.get("industry", ""))
    with agent_run("creative", f"Concepts for {p.get('business_name')}", T, prospect_id) as run:
        if claude.available():
            pkgs = [r for r in store.list("studio_packages", {"active": True})]
            catalog = "; ".join(f"{x['id']}: {x['name']} ${x['price_usd']} — {x['duration_seconds']}s" for x in pkgs)
            out = claude.structured(
                ConceptSet,
                system=("You are the creative director of a small animation studio that makes affordable animated "
                        "commercials for local businesses. Base every concept only on the verified facts provided. "
                        "Do not invent awards, menu items, prices, staff, statistics or results. If a fact is not "
                        "given, keep the concept generic for the industry."),
                prompt=f"Verified facts:\n{_facts(p)}\n\nPackages: {catalog}\n\nWrite three distinct animation "
                       f"concepts for this business and recommend the most appropriate package.",
                what=f"concepts for {p.get('business_name')}", run=run, effort="medium", max_tokens=4000)
            concepts = [c.model_dump() for c in out.concepts]
            rec, reason, source = out.recommended_package, out.recommendation_reason, "claude"
        else:
            concepts = [{"title": t, "logline": l, "hook": "", "visual_style": "2D animated",
                         "why_it_fits": f"Common high-performing angle for {ind['label'].lower()}."}
                        for t, l in ind["concepts"]]
            rec, reason, source = ind["default_package"], "Industry default (Claude not configured).", "playbook"
        row = store.insert("studio_concepts", {
            "prospect_id": prospect_id, "concepts": concepts, "recommended_package": rec,
            "recommendation_reason": reason, "source": source, "selected_index": 0,
        })
        if p.get("stage") in ("discovered", "qualified"):
            store.update(T, prospect_id, {"stage": "concept_created"})
        run.output = {"concept_id": row["id"], "source": source}
    return row


# ─── Agent 05 — Demo Studio ────────────────────────────────────────────────
class DemoFrame(BaseModel):
    frame: int
    description: str
    on_screen_text: str
    image_prompt: str


class Demo(BaseModel):
    script: str = Field(description="Voiceover or on-screen copy, at most 35 words")
    frames: list[DemoFrame] = Field(min_length=3, max_length=3)


def create_demo(concept_id: str, actor: str = "founder") -> dict:
    """Script + 3-frame storyboard (text). Concept art is a paid generation: it is prepared as a
    render job and queued for founder approval — static art by default, video only if asked."""
    store = get_store()
    c = store.get("studio_concepts", concept_id)
    p = store.get(T, c["prospect_id"])
    chosen = c["concepts"][c.get("selected_index", 0)]
    with agent_run("demo", f"Demo for {p.get('business_name')}", "studio_concepts", concept_id) as run:
        if claude.available():
            demo = claude.structured(
                Demo, system="You write tiny concept previews for animated commercials. Use only the facts given.",
                prompt=f"Facts:\n{_facts(p)}\n\nConcept: {chosen['title']} — {chosen['logline']}\n"
                       f"Write a 10-second script and a three-frame storyboard with an image-generation prompt per frame. "
                       f"Do not render the business's logo or real people; use generic branded colours.",
                what="demo storyboard", run=run, max_tokens=3000)
            demo_d = demo.model_dump()
        else:
            demo_d = {"script": chosen["logline"], "frames": [
                {"frame": i + 1, "description": d, "on_screen_text": "", "image_prompt": ""}
                for i, d in enumerate(["Opening hook", "Key benefit", "Call to action"])]}
        jobs = []
        for f in demo_d["frames"]:
            if f.get("image_prompt"):
                job = store.insert("studio_renders", {
                    "purpose": "demo", "concept_id": concept_id, "prospect_id": p["id"], "scene_no": f["frame"],
                    "kind": "image", "provider": "higgsfield", "prompt": f["image_prompt"],
                    "status": "awaiting_approval", "watermark": True, "public": False, "attempt": 1,
                })
                jobs.append(job["id"])
        store.update("studio_concepts", concept_id, {"demo": demo_d, "demo_render_ids": jobs})
        if jobs:
            from ..core import check_operating_budget
            from ..integrations.production_services import RatesMissing, estimate_scene_cost
            try:
                est = round(len(jobs) * estimate_scene_cost("higgsfield", 0, "image"), 2)
                check_operating_budget(est, "Concept art")  # speculative work is paid from the operating budget
            except RatesMissing:
                est = None
            for jid in jobs:
                store.update("studio_renders", jid, {"estimated_usd": (est or 0) / len(jobs)})
            request_approval("paid_generation", f"Concept art (3 frames) for {p.get('business_name')}",
                             entity="studio_concepts", entity_id=concept_id, requested_by="demo",
                             amount_usd=est or 0,
                             payload={"render_ids": jobs, "estimate_usd": est,
                                      "note": "Static images, watermarked, private preview only."
                                              + ("" if est is not None else " Set production rates to see a cost estimate.")})
        run.output = {"frames": len(demo_d["frames"]), "render_jobs": len(jobs)}
    return store.get("studio_concepts", concept_id)
