"""AGENT 03 — Creative director.

Deterministic, rule-based treatment writer: it reads the brief, lyrics keywords and the
music-intelligence section map and assembles concept, characters, wardrobe, locations,
palette, lighting, camera language and an act structure aligned to the song.
It does NOT call a paid LLM. A richer treatment authored in Claude Code can be supplied
through PUT /api/projects/{id}/treatment and is used verbatim by the storyboard agent.
"""
from __future__ import annotations

import hashlib
import json
import re
from collections import Counter

from .. import db
from .presets import KEYWORD_LOCATIONS, LOCATIONS, blend

STOP = set("""a an the and or but if to of in on at for with from by is are was were be been am i you he she it we they me my your our
their this that these those im i'm its it's dont don't cant can't wont won't yeah yea oh uh ooh na la just get got like all so up out
no not now what when where who how why do does did gonna wanna gotta ya yo let lets let's""".split())


def _seed(*parts: str) -> int:
    return int(hashlib.sha256("|".join(parts).encode()).hexdigest()[:8], 16) % 2_000_000_000


def lyric_keywords(text: str, n: int = 12) -> list[str]:
    words = re.findall(r"[a-zA-Z']{3,}", text.lower())
    return [w for w, _ in Counter(w for w in words if w not in STOP).most_common(n)]


def pick_locations(brief: str, lyrics: str, k: int = 6) -> list[str]:
    text = f"{brief}\n{lyrics}".lower()
    hits: list[tuple[int, str]] = []
    for pat, loc in KEYWORD_LOCATIONS:
        m = re.search(pat, text)
        if m and loc not in [h[1] for h in hits]:
            hits.append((m.start(), loc))
    # order by first appearance in the brief → narrative order
    locs = [loc for _, loc in sorted(hits)]
    for fallback in ("street", "rooftop", "city_wide", "stage"):
        if len(locs) >= 3:
            break
        if fallback not in locs:
            locs.append(fallback)
    return locs[:k]


def ensure_characters(artist_id: int, artist_name: str, preset: dict, brief: str) -> list[dict]:
    """Reusable artist identity: characters persist per artist and are reused across videos/albums."""
    existing = db.q("SELECT * FROM characters WHERE artist_id=? ORDER BY id", (artist_id,))
    if existing:
        return existing
    lead_desc = ("original character, the artist persona: a determined young Black entrepreneur and rapper in his late twenties, "
                 "short twists with a sharp fade, thin gold chain, focused confident eyes, athletic build")
    if re.search(r"\bshe\b|\bher\b|woman|female", brief.lower()):
        lead_desc = ("original character, the artist persona: a determined young woman entrepreneur and rapper in her late twenties, "
                     "sleek braids, gold hoop earrings, focused confident eyes")
    chars = [
        {"name": artist_name, "role": "lead / artist persona", "description": lead_desc,
         "wardrobe": "act-dependent: oversized black hoodie and cargo pants → tailored charcoal suit over a violet streetwear tee, white sneakers"},
        {"name": "The Partner", "role": "co-founder / creative lead",
         "description": "original character, sharp-witted creative director in her thirties, short silver-dyed bob, round glasses",
         "wardrobe": "cropped bomber jacket, black turtleneck, silver accessories"},
        {"name": "The Crew", "role": "studio team / animators",
         "description": "original ensemble of young animators and engineers, diverse, headphones, drawing tablets",
         "wardrobe": "matching violet studio jackets with an abstract logo"},
    ]
    for c in chars:
        db.ex("INSERT INTO characters(artist_id,name,role,description,wardrobe,seed) VALUES(?,?,?,?,?,?)",
              (artist_id, c["name"], c["role"], c["description"], c["wardrobe"], _seed(artist_name, c["name"])))
    return db.q("SELECT * FROM characters WHERE artist_id=? ORDER BY id", (artist_id,))


ARC = [
    ("Origins", "street-level survival — the grind before the empire", "street"),
    ("The Spark", "late nights building the first AI tools with almost nothing", "apartment"),
    ("The Studio", "launching an animation studio; the crew assembles", "animation_studio"),
    ("The Agency", "the digital agency explodes; content everywhere", "agency"),
    ("The Markets", "walking into capital markets; the boardroom bows", "boardroom"),
    ("The Empire", "surveying the media empire from the top floor", "penthouse"),
]


def create_treatment(project_id: int) -> dict:
    p = db.q1("SELECT * FROM video_projects WHERE id=?", (project_id,))
    if p["treatment_json"]:
        t = json.loads(p["treatment_json"])
        if t.get("authored_by") == "user":
            return t  # user/Claude-authored treatment wins
    song = db.q1("SELECT s.*, a.name artist_name FROM songs s LEFT JOIN artists a ON a.id=s.artist_id WHERE s.id=?", (p["song_id"],))
    from .analysis import load
    ana = load(song)
    lyrics_text = " ".join(s["text"] for s in ana["lyrics"]["segments"])
    keys = [k.strip() for k in p["aesthetic"].split("+")]
    preset = blend(keys, custom_style=p["creative_brief"] if keys == ["custom"] else "")
    brief = p["creative_brief"] or ""
    chars = ensure_characters(song["artist_id"], song["artist_name"], preset, brief)
    locs = pick_locations(brief, lyrics_text)

    # Acts: map rising narrative arc onto song sections in order
    sections = ana["sections"]
    arc = [a for a in ARC if a[2] in locs] if len([a for a in ARC if a[2] in locs]) >= 3 else ARC
    n_acts = max(1, min(len(arc), len(sections)))
    acts = []
    for i in range(n_acts):
        lo = int(i * len(sections) / n_acts)
        hi = int((i + 1) * len(sections) / n_acts)
        secs = sections[lo:hi] or [sections[-1]]
        name, beat, loc = arc[int(i * len(arc) / n_acts)]
        others = [lc for lc in locs if lc != loc]
        acts.append({"name": name, "beat": beat, "start": secs[0]["start"], "end": secs[-1]["end"],
                     "primary_location": loc, "secondary_locations": others[i % max(len(others), 1):][:2] if others else [],
                     "emotion": secs[len(secs) // 2]["emotion"]})

    kw = lyric_keywords(lyrics_text)
    concept = (f"{song['title']} — {preset['label']}. "
               + (brief.strip().split(".")[0] + "." if brief else "A cinematic rise told in the song's own rhythm.")
               + f" Told in {len(acts)} acts that climb with the track's energy ({ana['bpm']:.0f} BPM, {ana['key']}).")
    t = {
        "authored_by": "director_agent_rules",
        "concept": concept,
        "logline": brief.strip() or concept,
        "visual_treatment": preset["style"],
        "aesthetic": preset,
        "color_palette": preset["palette"],
        "lighting": preset["lighting"],
        "camera_language": "Locked-off wides for verses, pushing closer as energy rises; whip pans and zoom punches on bass hits in choruses; slow drift for reflective moments.",
        "characters": [{"id": c["id"], "name": c["name"], "role": c["role"], "description": c["description"],
                        "wardrobe": c["wardrobe"], "seed": c["seed"]} for c in chars],
        "locations": {k: LOCATIONS[k] for k in locs},
        "acts": acts,
        "lyric_keywords": kw,
        "original_designs_only": True,
    }
    db.ex("UPDATE video_projects SET treatment_json=?, concept=? WHERE id=?", (json.dumps(t), concept, project_id))
    return t
