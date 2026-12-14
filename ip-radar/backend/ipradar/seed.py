"""Seeding.

  python -m ipradar.seed build [N]   # LIVE: discover N stories across all categories, research, score; write snapshot
  python -m ipradar.seed load        # load seed/seed_snapshot.json into an empty database (no network needed)
  python -m ipradar.seed demo        # add a clearly-labelled DEMO franchise so the production screens have content

The snapshot holds real catalog records fetched on the build date (every row keeps its source URL and
retrieval timestamp). It contains no invented stories. Demo data is created only by `demo`, and is
flagged `is_demo` / decided_by="demo seed".
"""
from __future__ import annotations

import json
import sys
from datetime import date, datetime, timezone
from pathlib import Path

from sqlalchemy import DateTime, select
from sqlalchemy.orm import Session

from .db import Base, SessionLocal, init_db, session_scope
from .engines import copyright as cr
from .models import (ActivityLog, Approval, Author, CopyrightFinding, Edition, Franchise, IPScore, JurisdictionRule, ResearchEvidence,
                     Story, ToolCallLog)

SNAPSHOT = Path(__file__).resolve().parent.parent / "seed" / "seed_snapshot.json"
TABLES = [Author, Story, Edition, ResearchEvidence, CopyrightFinding, IPScore]


def ensure_jurisdiction_rules(s: Session) -> None:
    for code, j in cr.JURISDICTIONS.items():
        row = s.scalars(select(JurisdictionRule).where(JurisdictionRule.code == code)).first()
        params = {k: v for k, v in j.items() if k in ("life_plus", "legacy_death_cutoff", "rule")}
        if row is None:
            s.add(JurisdictionRule(code=code, name=j["name"], params=params, summary=j["summary"], reference_url=j["url"], rule_version=cr.RULE_VERSION))
        else:
            row.params, row.summary, row.reference_url, row.rule_version = params, j["summary"], j["url"], cr.RULE_VERSION


def _row(obj) -> dict:
    out = {}
    for c in obj.__table__.columns:
        v = getattr(obj, c.name)
        out[c.name] = v.isoformat() if isinstance(v, (datetime, date)) else v
    return out


def dump(path: Path = SNAPSHOT) -> dict:
    with SessionLocal() as s:
        data = {"built_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "note": "Genuine public-domain catalog records with provenance. Built by `python -m ipradar.seed build`.",
                "tables": {m.__tablename__: [_row(o) for o in s.scalars(select(m).order_by(m.id))] for m in TABLES}}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=1, default=str))
    return {k: len(v) for k, v in data["tables"].items()}


def load(path: Path = SNAPSHOT) -> dict:
    init_db()
    data = json.loads(path.read_text())
    with session_scope() as s:
        if s.scalar(select(Story.id).limit(1)):
            return {"skipped": "database already has stories"}
        ensure_jurisdiction_rules(s)
        counts = {}
        for m in TABLES:
            rows = data["tables"].get(m.__tablename__, [])
            for r in rows:
                for c in m.__table__.columns:
                    if isinstance(c.type, DateTime) and r.get(c.name):
                        r[c.name] = datetime.fromisoformat(r[c.name])
                s.add(m(**{k: v for k, v in r.items() if k in m.__table__.columns}))
            s.flush()
            counts[m.__tablename__] = len(rows)
        s.add(ActivityLog(event_type="seed.loaded", message=f"Loaded seed snapshot built {data['built_at']} ({counts.get('stories', 0)} stories)",
                          data=counts))
    return counts


def build(n: int = 64) -> dict:
    """Live build: one scan across all categories, then research + demand + score for every story."""
    from . import services as sv
    from .connectors import gutenberg
    init_db()
    with session_scope() as s:
        ensure_jurisdiction_rules(s)
        cfg = {"enabled": True, "paused": False, "interval_hours": 24, "max_new_per_scan": n, "max_enrich_per_scan": max(n * 3, 150),
               "sources": ["gutenberg", "internet_archive"], "categories": [], "language": "en", "min_pub_year": None, "max_pub_year": None,
               "last_scan_at": None}
        from . import settings_store
        settings_store.put(s, "scanner", cfg)
    with session_scope() as s:
        r = sv.call_tool(s, "discover_public_domain_stories", {"limit": n, "sources": ["gutenberg", "internet_archive"]}, caller="seed")
        print("discover:", {k: v for k, v in r.get("result", {}).items() if k != "new_story_ids"}, r.get("error"))
    with SessionLocal() as s:
        ids = [i for (i,) in s.execute(select(Story.id).order_by(Story.id))]
    for i, sid in enumerate(ids):
        with session_scope() as s:
            for tool, args in (("research_copyright_status", {"story_id": sid}), ("analyze_audience_demand", {"story_id": sid}),
                               ("calculate_ip_score", {"story_id": sid})):
                out = sv.call_tool(s, tool, args, caller="seed")
                if not out["ok"]:
                    print(f"  ! {tool} #{sid}: {out['error']}")
            st = s.get(Story, sid)
            print(f"[{i + 1}/{len(ids)}] {st.copyright_status:6} {st.overall_score or 0:5.1f}  {st.title[:70]!r}")
    with session_scope() as s:
        s.query(ToolCallLog).delete()
    return dump()


def demo() -> dict:
    """Create one clearly-labelled DEMO franchise from the top GREEN story, using template generators only."""
    from . import services as sv
    with session_scope() as s:
        if s.scalars(select(Franchise).where(Franchise.is_demo.is_(True))).first():
            return {"skipped": "demo franchise exists"}
        st = s.scalars(select(Story).where(Story.copyright_status == "GREEN").order_by(Story.overall_score.desc())).first()
        if not st:
            return {"error": "no GREEN story to demo"}
        st.approval_state = "approved"
        s.add(Approval(target_type="story", target_id=st.id, gate="ip", decision="approved", decided_by="demo seed",
                       reason="DEMO DATA: automatic approval so the production screens have content. Not a real human approval."))
        s.flush()
        fb = sv.call_tool(s, "generate_franchise_bible", {"story_id": st.id}, caller="demo-seed")
        if not fb["ok"]:
            return {"error": fb["error"]}
        fid = fb["result"]["franchise_id"]
        fr = s.get(Franchise, fid)
        fr.is_demo = True
        fr.name = "[DEMO] " + fr.name
        sv.call_tool(s, "generate_character_bible", {"franchise_id": fid}, caller="demo-seed")
        se = sv.call_tool(s, "generate_season_outline", {"franchise_id": fid, "episodes": 15}, caller="demo-seed")
        from .models import Season
        season = s.get(Season, se["result"]["season_id"])
        for ep in season.episodes[:3]:
            sv.call_tool(s, "generate_episode_script", {"episode_id": ep.id}, caller="demo-seed")
            sv.call_tool(s, "generate_animation_prompt", {"episode_id": ep.id, "platform": "higgsfield"}, caller="demo-seed")
        sv.call_tool(s, "generate_merchandise_concepts", {"franchise_id": fid}, caller="demo-seed")
        return {"franchise_id": fid, "story": st.title}


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "load"
    if cmd == "build":
        print(build(int(sys.argv[2]) if len(sys.argv) > 2 else 64))
    elif cmd == "load":
        print(load())
    elif cmd == "demo":
        print(demo())
    elif cmd == "dump":
        print(dump())
    else:
        print(__doc__)
