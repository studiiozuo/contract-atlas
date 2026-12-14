"""Creative development: franchise bible, characters, season outline, episode scripts, animation
prompts, merchandise and distribution plans.

Two paths, same output schemas:
  * LLM (Claude) when credentials are configured — `generated_by = "claude:<model>"`.
  * Deterministic TEMPLATE drafts grounded in the actual source text (chapter headings and passages)
    — `generated_by = "template"`. These are scaffolds for a writer, and are labelled as such.
"""
from __future__ import annotations

import hashlib
import re
from typing import Optional

from pydantic import BaseModel, Field

from . import llm

TEMPLATE_BANNER = "TEMPLATE DRAFT — generated without an LLM from the source text. Rewrite before production."

# ------------------------------------------------------------------------------------------- schemas


class Location(BaseModel):
    name: str
    description: str


class VisualIdentity(BaseModel):
    style: str
    palette: list[str]
    line_and_texture: str
    lighting: str
    reference_keywords: list[str]


class FranchiseBibleOut(BaseModel):
    franchise_name: str
    logline: str
    adaptation_concept: str
    target_audience: str
    tone: str
    themes: list[str]
    visual_identity: VisualIdentity
    setting: str
    world_rules: list[str]
    locations: list[Location]
    from_source: list[str] = Field(description="Public-domain elements used from the source")
    original_additions: list[str] = Field(description="New, ownable elements this franchise adds")
    season_arcs: list[str]
    spinoffs: list[str]
    animation_style_options: list[str]
    recommended_episode_count: int
    production_difficulty: str
    sponsorship_categories: list[str]
    audience_analysis: str
    competitor_analysis: str


class CharacterOut(BaseModel):
    name: str
    role: str
    source_basis: str
    original_elements: str
    personality: str
    design_brief: str
    silhouette: str
    palette: list[str]
    wardrobe: str
    signature_prop: str
    voice: str
    reference_prompt: str
    do_not_use: list[str]


class CharactersOut(BaseModel):
    characters: list[CharacterOut]


class EpisodeOutline(BaseModel):
    number: int
    title: str
    logline: str
    source_passage: str
    hook: str
    conflict: str
    development: str
    ending: str


class SeasonOut(BaseModel):
    title: str
    synopsis: str
    episodes: list[EpisodeOutline]


class Line(BaseModel):
    speaker: str
    line: str


class SceneOut(BaseModel):
    scene: int
    start_sec: int
    end_sec: int
    location: str
    shot: str
    camera: str
    action: str
    sound: str
    lines: list[Line]


class EpisodeScriptOut(BaseModel):
    scenes: list[SceneOut]
    thumbnail_prompt: str
    caption: str
    hashtags: list[str]


class MerchConcept(BaseModel):
    name: str
    category: str
    description: str
    based_on_original_asset: str
    est_unit_cost_usd: float
    est_retail_usd: float
    risk_note: str


class MerchOut(BaseModel):
    concepts: list[MerchConcept]


class PlatformPlan(BaseModel):
    platform: str
    format: str
    cadence: str
    hook_strategy: str
    notes: str


class DistributionOut(BaseModel):
    platforms: list[PlatformPlan]
    launch_sequence: list[str]


# ------------------------------------------------------------------------------------------- helpers

def _seed(*parts: str) -> int:
    return int(hashlib.sha256("|".join(parts).encode()).hexdigest()[:8], 16)


def _pick(seq, seed: int, i: int = 0):
    return seq[(seed + i * 7919) % len(seq)]


def strip_gutenberg(text: str) -> str:
    m = re.search(r"\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n", text, re.I)
    if m:
        text = text[m.end():]
    m = re.search(r"\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG", text, re.I)
    if m:
        text = text[:m.start()]
    return text.strip()


_HEAD = re.compile(r"^\s*((?:CHAPTER|Chapter|BOOK|Book|STORY|Story|PART|Part|LETTER|Letter|FABLE|TALE)\s+[IVXLCDM\d]+\.?[^\n]{0,80}|[A-Z][A-Z ,'\-]{6,60})\s*$", re.M)


def source_segments(text: Optional[str], n: int) -> list[dict]:
    """Split the source into n contiguous segments, each with a heading and a short opening passage."""
    if not text:
        return [{"heading": f"Part {i + 1}", "passage": ""} for i in range(n)]
    body = strip_gutenberg(text)
    heads = [(m.start(), m.group(1).strip()) for m in _HEAD.finditer(body)]
    heads = [h for h in heads if not re.match(r"^(CONTENTS|ILLUSTRATIONS|PREFACE|INTRODUCTION|THE END)\b", h[1])]
    if len(heads) >= n:
        step = len(heads) / n
        chosen = [heads[int(i * step)] for i in range(n)]
    else:
        L = len(body)
        chosen = [(int(i * L / n), f"Part {i + 1}") for i in range(n)]
    out = []
    for pos, head in chosen:
        chunk = body[pos: pos + 3000]
        sentences = [s.strip().replace("\n", " ") for s in re.split(r"(?<=[.!?])\s+", chunk) if len(s.strip()) > 60]
        passage = re.sub(r"\s+", " ", sentences[1] if len(sentences) > 1 else (sentences[0] if sentences else ""))[:280]
        out.append({"heading": re.sub(r"\s+", " ", head)[:90].title() if head.isupper() else head[:90], "passage": passage})
    return out


NAME_PARTS = {
    "Japanese folklore": (["Ki", "Ha", "Yu", "Sora", "Ren", "Mi", "Tsu", "Aki"], ["ko", "ru", "no", "ma", "ri", "shi", "ka"]),
    "Chinese mythology": (["Lin", "Mei", "Shu", "Yan", "Bao", "Jin", "Lu"], ["-Ling", "-Wei", "-Fen", "-Tao", "-Rui"]),
    "African folklore": (["Ama", "Kofi", "Zu", "Nia", "Ade", "Ola", "Tema"], ["ri", "ni", "ka", "bo", "la", "de"]),
    "Ancient mythology": (["Thal", "Ory", "Kal", "Ner", "Ari", "Lys", "Dem"], ["ion", "ea", "os", "ara", "eus", "ia"]),
}
DEFAULT_NAMES = (["Wren", "Pip", "Mara", "Tobin", "Ivo", "Fen", "Odile", "Bram", "Juno", "Cass"], ["", "", "ley", "ett", "a", "o"])
ROLES = ["Protagonist", "Mentor", "Antagonist", "Companion", "Wildcard"]


def _name(cats: list[str], seed: int, i: int) -> str:
    pre, suf = next((NAME_PARTS[c] for c in cats if c in NAME_PARTS), DEFAULT_NAMES)
    return (_pick(pre, seed, i) + _pick(suf, seed, i + 3)).replace("--", "-").title().replace("-", "-")


STYLES = {
    "Horror": ("moody paper-cutout silhouette animation", ["ink black", "bone white", "arterial red", "fog teal"], "chiaroscuro moonlight"),
    "Japanese folklore": ("ukiyo-e inspired 2D with flat colour planes", ["vermilion", "indigo", "rice paper cream", "pine green"], "lantern glow"),
    "Chinese mythology": ("ink-wash 2D with gold-leaf accents", ["cinnabar", "jade", "ink black", "gold"], "soft mist diffusion"),
    "African folklore": ("bold graphic 2D with textile-pattern textures", ["terracotta", "ochre", "indigo", "savanna gold"], "warm golden hour"),
    "Classic science fiction": ("retro-futurist 2.5D with halftone grain", ["atomic teal", "rust orange", "chrome", "deep space navy"], "neon rim light"),
    "Detective stories": ("noir 2D with limited palette and rain FX", ["gaslight amber", "charcoal", "oxblood", "slate"], "hard key light"),
    "Educational fables": ("storybook gouache 2D, rounded shapes", ["meadow green", "sky blue", "sunflower", "berry"], "bright soft daylight"),
    "European fairy tales": ("storybook gouache 2D with woodcut texture", ["forest green", "candle gold", "plum", "snow white"], "storybook glow"),
}
DEFAULT_STYLE = ("stylised 2D with painterly backgrounds", ["deep teal", "warm amber", "cream", "charcoal"], "cinematic soft light")


def _style(cats: list[str]):
    return next((STYLES[c] for c in cats if c in STYLES), DEFAULT_STYLE)


def _ctx(story: dict) -> str:
    return (f"SOURCE: \"{story['title']}\" by {story.get('author') or 'anonymous/traditional'} "
            f"({story.get('pub_year') or 'date n/a'}). Categories: {', '.join(story.get('categories') or [])}.\n"
            f"Synopsis: {story.get('synopsis') or 'n/a'}\n"
            f"Copyright status: {story.get('copyright_status')}. Known protected adaptations/risks to AVOID: "
            f"{'; '.join(r['note'] for r in story.get('risks') or []) or 'none recorded'}\n")


def _llm(model, prompt: str):
    out, usage = llm.generate(model, prompt)
    usage["generated_by"] = f"claude:{usage['model']}"
    return out, usage


TEMPLATE_USAGE = {"generated_by": "template", "tokens_in": 0, "tokens_out": 0, "cost_usd": 0.0}

# ------------------------------------------------------------------------------------------- generators


def franchise_bible(story: dict, use_llm: bool = True) -> tuple[FranchiseBibleOut, dict]:
    if use_llm and llm.available():
        return _llm(FranchiseBibleOut, _ctx(story) + "\nWrite the franchise bible for a 90-second-episode vertical animated series "
                    "(15–20 episodes per season). Give it a new, trademark-searchable franchise name that does not reuse the source title verbatim.")
    cats = story.get("categories") or []
    seed = _seed(story["title"])
    style, palette, light = _style(cats)
    short = re.split(r"[;:,(]| or ", story["title"])[0].strip()
    prefix = _pick(["Tales from", "The Untold", "Beyond", "Echoes of", "Legends of", "Shadows of"], seed)
    adult = "adult" in (story.get("audiences") or [])
    return FranchiseBibleOut(
        franchise_name=f"{prefix} {short}"[:80],
        logline=f"A serialized, original-character reimagining of {short} told in 90-second vertical episodes.",
        adaptation_concept=(f"{TEMPLATE_BANNER} Adapts the public-domain text of \"{story['title']}\" "
                            f"({story.get('pub_year') or 'n/a'}) episode by episode, adding an original point-of-view character and a "
                            f"distinct visual world so the franchise's ownable assets are new."),
        target_audience="Adults 18–34 on short-form video" if adult else "Families and kids 8–14 on short-form video",
        tone="Suspenseful, atmospheric" if adult else "Warm, adventurous, funny",
        themes=["Courage under pressure", "Belonging", "Consequences of ambition"],
        visual_identity=VisualIdentity(style=style, palette=palette, line_and_texture="Clean silhouettes readable at phone size; textured backgrounds",
                                       lighting=light, reference_keywords=[c.lower() for c in cats][:4] + ["vertical 9:16", "character-first framing"]),
        setting=f"A stylised version of the source's world: {(story.get('synopsis') or '')[:200]}",
        world_rules=["Every episode resolves one micro-conflict and opens the next", "The original narrator character appears in every episode",
                     "Visual motifs are original to this franchise"],
        locations=[Location(name=s["heading"], description=s["passage"][:160] or "Location drawn from this part of the source")
                   for s in (story.get("segments") or [])[:4]] or [Location(name="Primary setting", description="From the source text")],
        from_source=["Plot events and order of the original text", "Character roles from the source", "Public-domain setting"],
        original_additions=["Franchise title and logo", "Original narrator/companion character", "Character designs and colour scripts",
                            "Episode cliffhanger structure", "Merchandise assets"],
        season_arcs=["Season 1: faithful adaptation of the source's main arc", "Season 2: original continuation with the narrator character",
                     "Season 3: spin-off arcs for supporting characters"],
        spinoffs=["Narrator character mini-series", "'Lore' explainer shorts about the source's world"],
        animation_style_options=[style, "limited-animation motion comic", "3D-look toon shading"],
        recommended_episode_count=18,
        production_difficulty="medium",
        sponsorship_categories=(["Gaming", "Streaming apps", "Snacks/beverages"] if adult else
                                ["Educational apps", "Toys", "Children's books", "Family travel"]),
        audience_analysis=("Template: no audience research performed. Reader-interest metrics on the profile are the only measured data."),
        competitor_analysis=("Template: adaptation saturation is assessed as " + (story.get("saturation") or "unknown") +
                             ". Search YouTube/TikTok for existing adaptations before greenlighting."),
    ), dict(TEMPLATE_USAGE)


def character_bible(story: dict, bible: dict, use_llm: bool = True) -> tuple[CharactersOut, dict]:
    if use_llm and llm.available():
        return _llm(CharactersOut, _ctx(story) + f"\nFranchise: {bible.get('franchise_name')} — visual style {bible.get('visual_identity')}.\n"
                    "Create 5 recurring characters with ORIGINAL names and designs. Each reference_prompt must be a self-contained "
                    "image-generation prompt for a character turnaround sheet (front/side/back, neutral pose, plain background) in the franchise style.")
    cats = story.get("categories") or []
    seed = _seed(story["title"], "chars")
    style = (bible.get("visual_identity") or {}).get("style", _style(cats)[0])
    pal = (bible.get("visual_identity") or {}).get("palette", _style(cats)[1])
    chars = []
    for i, role in enumerate(ROLES):
        name = _name(cats, seed, i)
        colours = [pal[(i + k) % len(pal)] for k in range(3)]
        prop = _pick(["brass lantern", "folded map", "carved staff", "pocket watch", "paper charm", "worn satchel", "bone flute"], seed, i)
        shape = _pick(["tall and narrow", "small and round", "broad-shouldered", "wiry and angular", "hunched and cloaked"], seed, i)
        chars.append(CharacterOut(
            name=name, role=role,
            source_basis=f"{TEMPLATE_BANNER} Fills the {role.lower()} role in \"{story['title']}\"; map to the matching source character during rewrite.",
            original_elements=f"Name '{name}', silhouette, palette, signature prop ({prop}) and voice are original to this franchise.",
            personality=_pick(["curious and stubborn", "calm, secretive", "charming but ruthless", "loyal, anxious, funny", "chaotic and honest"], seed, i),
            design_brief=f"{shape} silhouette readable at thumbnail size; primary colours {', '.join(colours)}; carries a {prop}.",
            silhouette=shape, palette=colours, wardrobe="Period-inspired but simplified; one signature garment",
            signature_prop=prop, voice=_pick(["bright tenor", "low warm alto", "dry baritone", "quick soprano", "gravelly whisper"], seed, i),
            reference_prompt=(f"Character turnaround sheet of {name}, {role.lower()}, {shape} build, {', '.join(colours)} colour scheme, "
                              f"holding a {prop}, {style}, front view, side view, back view, neutral pose, plain light background, "
                              "consistent proportions, no text"),
            do_not_use=[r["note"][:120] for r in (story.get("risks") or [])][:3] or ["Designs from any film or TV adaptation"],
        ))
    return CharactersOut(characters=chars), dict(TEMPLATE_USAGE)


BEATS_HOOK = ["A scream cuts the silence", "Something impossible appears", "A secret is overheard", "A door that should be locked swings open",
              "A stranger arrives with a warning", "The ground begins to shake"]


def season_outline(story: dict, bible: dict, characters: list[dict], episodes: int = 18, use_llm: bool = True) -> tuple[SeasonOut, dict]:
    segs = story.get("segments") or source_segments(None, episodes)
    if use_llm and llm.available():
        segtxt = "\n".join(f"{i + 1}. {s['heading']}: {s['passage']}" for i, s in enumerate(segs[:episodes]))
        chars = ", ".join(f"{c['name']} ({c['role']})" for c in characters)
        return _llm(SeasonOut, _ctx(story) + f"\nFranchise: {bible.get('franchise_name')}. Recurring characters: {chars}.\n"
                    f"Source segments, one per episode:\n{segtxt}\n\nOutline a season of exactly {episodes} 90-second episodes. Each has an "
                    "opening hook, a conflict, a character-development beat and a cliffhanger or memorable ending. Keep continuity.")
    seed = _seed(story["title"], "season")
    lead = characters[0]["name"] if characters else "The hero"
    rival = characters[2]["name"] if len(characters) > 2 else "the rival"
    eps = []
    for i in range(episodes):
        s = segs[i] if i < len(segs) else {"heading": f"Part {i + 1}", "passage": ""}
        eps.append(EpisodeOutline(
            number=i + 1, title=s["heading"][:70] if not s["heading"].startswith("Part ") else f"Episode {i + 1}",
            logline=f"{lead} faces the events of '{s['heading']}'." + (f" Source: \"{s['passage'][:140]}…\"" if s["passage"] else ""),
            source_passage=s["passage"],
            hook=_pick(BEATS_HOOK, seed, i) + ".",
            conflict=f"{lead} is blocked by {rival if i % 3 == 2 else 'the situation the source sets up'}.",
            development=f"{lead} learns something that changes how they see {rival if i % 2 else 'their goal'}.",
            ending="Cliffhanger: a reveal that pulls into the next episode." if i < episodes - 1 else "Season finale: the arc resolves and a new mystery is seeded.",
        ))
    return SeasonOut(title=f"{bible.get('franchise_name', story['title'])} — Season 1",
                     synopsis=f"{TEMPLATE_BANNER} {episodes} episodes that follow the source in order, one segment per episode.",
                     episodes=eps), dict(TEMPLATE_USAGE)


SCENE_PLAN = [  # (label, start, end, shot, camera)
    ("Hook", 0, 8, "Extreme close-up", "Snap zoom in"),
    ("Setup", 8, 22, "Medium shot", "Slow push-in"),
    ("Conflict", 22, 45, "Two-shot", "Handheld drift"),
    ("Turn", 45, 65, "Over-the-shoulder", "Rack focus"),
    ("Climax", 65, 82, "Low-angle wide", "Fast dolly out"),
    ("Ending", 82, 90, "Close-up", "Hold, then smash cut to black"),
]


def episode_script(story: dict, bible: dict, characters: list[dict], outline: dict, use_llm: bool = True) -> tuple[EpisodeScriptOut, dict]:
    if use_llm and llm.available():
        chars = "; ".join(f"{c['name']} ({c['role']}, voice: {c.get('voice', '')})" for c in characters)
        return _llm(EpisodeScriptOut, _ctx(story) + f"\nFranchise: {bible.get('franchise_name')}. Visual style: {bible.get('visual_identity')}.\n"
                    f"Characters: {chars}\nEpisode {outline['number']}: {outline['title']} — {outline['logline']}\n"
                    f"Beats: hook={outline['hook']} conflict={outline['conflict']} development={outline['development']} ending={outline['ending']}\n"
                    f"Source passage: {outline.get('source_passage', '')}\n\nWrite the complete 90-second script as 5–7 scenes with exact "
                    "timings that sum to 90 seconds, exact dialogue with speaker names (short lines: ~2.5 words/second), shot types, camera "
                    "directions and sound directions. Also a thumbnail prompt and a social caption.")
    lead = characters[0]["name"] if characters else "HERO"
    other = characters[3]["name"] if len(characters) > 3 else "COMPANION"
    rival = characters[2]["name"] if len(characters) > 2 else "RIVAL"
    passage = outline.get("source_passage") or outline["logline"]
    lines_by_beat = {
        "Hook": [Line(speaker=lead, line=f"[PLACEHOLDER] {outline['hook']}")],
        "Setup": [Line(speaker="NARRATOR", line=f"[PLACEHOLDER — adapt] {passage[:110]}")],
        "Conflict": [Line(speaker=rival, line="[PLACEHOLDER] You don't belong here."), Line(speaker=lead, line="[PLACEHOLDER] Watch me.")],
        "Turn": [Line(speaker=other, line=f"[PLACEHOLDER] {outline['development'][:80]}")],
        "Climax": [Line(speaker=lead, line="[PLACEHOLDER] Now!")],
        "Ending": [Line(speaker="NARRATOR", line=f"[PLACEHOLDER] {outline['ending'][:80]}")],
    }
    loc = outline["title"]
    scenes = [SceneOut(scene=i + 1, start_sec=s, end_sec=e, location=loc, shot=shot, camera=cam,
                       action=f"{label}: {outline.get(label.lower(), outline['logline']) if label.lower() in outline else outline['logline']}",
                       sound={"Hook": "Sharp sting, then silence", "Setup": "Ambient bed + narrator", "Conflict": "Rising percussion",
                              "Turn": "Music drops to a single held note", "Climax": "Full score hit", "Ending": "Cliffhanger sting"}[label],
                       lines=lines_by_beat[label])
              for i, (label, s, e, shot, cam) in enumerate(SCENE_PLAN)]
    style = (bible.get("visual_identity") or {}).get("style", "stylised 2D")
    return EpisodeScriptOut(
        scenes=scenes,
        thumbnail_prompt=f"Vertical thumbnail, {lead} in extreme close-up reacting to '{outline['hook']}', {style}, high contrast, bold readable silhouette, no text",
        caption=f"Ep {outline['number']}: {outline['title']} — {outline['hook']} #animation #shorts",
        hashtags=["#animation", "#shorts", "#storytime"],
    ), dict(TEMPLATE_USAGE)


PLATFORMS = {
    "generic": "Generic text-to-video prompt (copy into any supported generator)",
    "openart": "OpenArt — paste into OpenArt's web app. No public OpenArt video API was verified for this build.",
    "higgsfield": "Higgsfield — paste into the Higgsfield web app, or run it through the Higgsfield MCP server from Claude Code "
                  "with your explicit approval of the credit cost. This app never starts paid generation on its own.",
}


def animation_prompts(script: list[dict], characters: list[dict], bible: dict, platform: str = "generic", aspect: str = "9:16") -> list[dict]:
    """Turn a scripted episode into per-scene, copy-ready generation prompts."""
    if platform not in PLATFORMS:
        raise ValueError(f"Unknown platform '{platform}'. Options: {', '.join(PLATFORMS)}")
    vi = bible.get("visual_identity") or {}
    char_tokens = {c["name"]: f"{c['name']} ({c.get('design_brief', '')[:140]})" for c in characters}
    out = []
    for sc in script:
        speakers = [l["speaker"] for l in sc.get("lines", []) if l["speaker"] in char_tokens]
        cast = "; ".join(char_tokens[s] for s in dict.fromkeys(speakers)) or "no recurring character on screen"
        dur = sc["end_sec"] - sc["start_sec"]
        prompt = (f"{aspect} vertical frame. {vi.get('style', 'stylised 2D animation')}. Palette: {', '.join(vi.get('palette', []))}. "
                  f"Lighting: {vi.get('lighting', 'cinematic')}. Location: {sc['location']}. Action: {sc['action']}. "
                  f"Characters: {cast}. Shot: {sc['shot']}. Camera: {sc['camera']}. Duration: {dur}s.")
        item = {"scene": sc["scene"], "duration_sec": dur, "aspect": aspect, "platform": platform, "prompt": prompt,
                "negative_prompt": "photorealistic faces of real people, logos, watermarks, text, designs from existing film adaptations, extra limbs",
                "dialogue_for_voice": [f"{l['speaker']}: {l['line']}" for l in sc.get("lines", [])],
                "sound": sc.get("sound"), "character_refs": list(dict.fromkeys(speakers)), "how_to_use": PLATFORMS[platform]}
        out.append(item)
    return out


def merchandise(story: dict, bible: dict, characters: list[dict], use_llm: bool = True) -> tuple[MerchOut, dict]:
    if use_llm and llm.available():
        return _llm(MerchOut, _ctx(story) + f"\nFranchise: {bible.get('franchise_name')}. Characters: "
                    f"{', '.join(c['name'] for c in characters)}.\nPropose 6 merchandise concepts built ONLY on this franchise's original "
                    "assets (designs, names, logo). Unit costs/retail are rough planning estimates.")
    fr = bible.get("franchise_name", story["title"])
    lead = characters[0]["name"] if characters else "lead character"
    items = [("Vinyl figure", "Collectibles", 6.5, 24.99), ("Sticker sheet", "Stationery", 0.6, 5.99), ("Enamel pin set", "Accessories", 2.2, 14.99),
             ("Graphic tee", "Apparel", 7.0, 27.99), ("Illustrated story book", "Publishing", 4.5, 16.99), ("Plush", "Toys", 5.5, 22.99)]
    return MerchOut(concepts=[MerchConcept(
        name=f"{fr}: {lead} {n}" if i % 2 == 0 else f"{fr} {n}", category=cat,
        description=f"{TEMPLATE_BANNER} {n} featuring the franchise's original designs.",
        based_on_original_asset=f"{lead}'s original design" if i % 2 == 0 else "Franchise logo and colour script",
        est_unit_cost_usd=c, est_retail_usd=r,
        risk_note="Clear the franchise name with a USPTO trademark search before producing.")
        for i, (n, cat, c, r) in enumerate(items)]), dict(TEMPLATE_USAGE)


def distribution(story: dict, bible: dict, use_llm: bool = True) -> tuple[DistributionOut, dict]:
    if use_llm and llm.available():
        return _llm(DistributionOut, _ctx(story) + f"\nFranchise: {bible.get('franchise_name')}; audience {bible.get('target_audience')}.\n"
                    "Plan platform-specific publishing and audience development for 90-second vertical episodes plus 16:9 compilations.")
    return DistributionOut(platforms=[
        PlatformPlan(platform="YouTube Shorts", format="9:16, 90s", cadence="3 episodes/week", hook_strategy="First 2 seconds show the hook beat",
                     notes="Pin a comment linking the full-season 16:9 compilation."),
        PlatformPlan(platform="TikTok", format="9:16, 90s", cadence="Daily during launch", hook_strategy="On-screen question in frame 1",
                     notes="Use series playlists; reply to comments with the next episode."),
        PlatformPlan(platform="Instagram Reels", format="9:16, 90s", cadence="3/week", hook_strategy="Character close-up first frame",
                     notes="Carousel character cards between episodes."),
        PlatformPlan(platform="YouTube (long form)", format="16:9 compilation", cadence="1 per completed season",
                     hook_strategy="Season trailer as first chapter", notes="Chapters per episode; end screen to next season."),
    ], launch_sequence=[f"{TEMPLATE_BANNER}", "Teaser + character cards (week 0)", "Episodes 1–3 same day (week 1)",
                        "Steady cadence; compilation after episode 18", "Distribution requires human approval in the app"]), dict(TEMPLATE_USAGE)
