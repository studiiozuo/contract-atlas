"""Visual aesthetic presets used by the Creative Director, Storyboard and Editor."""
from __future__ import annotations

PRESETS: dict[str, dict] = {
    "anime_premium": {
        "label": "Premium 2D Japanese anime",
        "style": "premium 2D Japanese anime film still, cel shading, clean line art, detailed painted backgrounds, cinematic anime key visual",
        "palette": ["#0d0b1a", "#7c3aed", "#f472b6", "#fde68a"],
        "lighting": "rim light, golden hour glow, bloom",
        "grade": {"contrast": 1.08, "saturation": 1.18, "gamma": 1.0},
        "negative": "photorealistic, 3d render, blurry, deformed hands, extra fingers, watermark, text, logo, signature, low quality",
    },
    "hiphop_cinematic": {
        "label": "Cinematic hip-hop",
        "style": "cinematic hip-hop music video still, anamorphic lens, 35mm film grain, shallow depth of field",
        "palette": ["#0a0a0a", "#a855f7", "#f59e0b", "#e5e7eb"],
        "lighting": "neon practicals, hard key light, haze",
        "grade": {"contrast": 1.12, "saturation": 1.05, "gamma": 0.96},
        "negative": "cartoon, deformed, blurry, watermark, text, logo, low quality",
    },
    "photoreal_luxury": {
        "label": "Photorealistic luxury",
        "style": "photorealistic luxury editorial photograph, medium format, high-end fashion campaign",
        "palette": ["#0b0b0b", "#c9a227", "#f5f5f4", "#1f2937"],
        "lighting": "soft key, specular highlights, polished marble reflections",
        "grade": {"contrast": 1.06, "saturation": 0.95, "gamma": 1.0},
        "negative": "cartoon, anime, deformed, watermark, text, logo, cheap, low quality",
    },
    "urban_streetwear": {
        "label": "Urban streetwear",
        "style": "urban streetwear lookbook photography, gritty city texture, wide angle",
        "palette": ["#111111", "#ef4444", "#facc15", "#f4f4f5"],
        "lighting": "overcast daylight, sodium street lights",
        "grade": {"contrast": 1.1, "saturation": 1.0, "gamma": 0.97},
        "negative": "deformed, watermark, text, logo, low quality",
    },
    "openworld_3d": {
        "label": "3D open-world game aesthetic",
        "style": "3D open-world video game cinematic, unreal engine style render, volumetric fog, stylized realism",
        "palette": ["#0f172a", "#38bdf8", "#f97316", "#e2e8f0"],
        "lighting": "volumetric god rays, global illumination",
        "grade": {"contrast": 1.05, "saturation": 1.1, "gamma": 1.0},
        "negative": "2d, flat, deformed, watermark, HUD, text, logo, low quality",
    },
    "corporate_thriller": {
        "label": "Corporate thriller",
        "style": "corporate thriller film still, glass skyscraper interiors, cold steel tones, Fincher-like composition",
        "palette": ["#05070a", "#0ea5e9", "#64748b", "#e2e8f0"],
        "lighting": "low-key, venetian blind shadows, monitor glow",
        "grade": {"contrast": 1.15, "saturation": 0.85, "gamma": 0.95},
        "negative": "cartoonish, bright pastel, deformed, watermark, text, logo, low quality",
    },
    "cyberpunk": {
        "label": "Cyberpunk",
        "style": "cyberpunk megacity, holographic billboards, rain-soaked streets, blade-runner atmosphere",
        "palette": ["#07030f", "#d946ef", "#22d3ee", "#fef08a"],
        "lighting": "neon magenta and cyan, wet reflections",
        "grade": {"contrast": 1.12, "saturation": 1.25, "gamma": 0.95},
        "negative": "daylight, pastoral, deformed, watermark, text, logo, low quality",
    },
    "dark_cinematic": {
        "label": "Dark cinematic",
        "style": "dark cinematic film still, chiaroscuro, moody, high contrast",
        "palette": ["#030303", "#7f1d1d", "#a8a29e", "#fafaf9"],
        "lighting": "single hard source, deep shadows",
        "grade": {"contrast": 1.2, "saturation": 0.8, "gamma": 0.92},
        "negative": "bright, cheerful, deformed, watermark, text, logo, low quality",
    },
    "abstract_psychedelic": {
        "label": "Abstract psychedelic",
        "style": "abstract psychedelic art, fluid fractal forms, liquid chrome, kaleidoscopic",
        "palette": ["#12002b", "#ff00aa", "#00ffd5", "#ffe600"],
        "lighting": "iridescent glow",
        "grade": {"contrast": 1.05, "saturation": 1.35, "gamma": 1.0},
        "negative": "watermark, text, logo, low quality",
    },
    "animated_performance": {
        "label": "Animated performance",
        "style": "animated music performance, stylized 2D animation, stage lights, dynamic pose",
        "palette": ["#0b0713", "#8b5cf6", "#f43f5e", "#f8fafc"],
        "lighting": "stage spotlights, lens flares",
        "grade": {"contrast": 1.08, "saturation": 1.15, "gamma": 1.0},
        "negative": "photorealistic, deformed, watermark, text, logo, low quality",
    },
    "bathtub_ceos": {
        "label": "Bathtub CEOs universe",
        "style": "Bathtub CEOs universe: satirical luxury business comedy, executives in clawfoot bathtubs in penthouse boardrooms, glossy editorial illustration",
        "palette": ["#0c0a09", "#7c3aed", "#fbbf24", "#f5f5f4"],
        "lighting": "warm penthouse glow, city lights through glass",
        "grade": {"contrast": 1.06, "saturation": 1.1, "gamma": 1.0},
        "negative": "nudity, deformed, watermark, text, logo, low quality",
    },
    "custom": {
        "label": "Custom aesthetic",
        "style": "",
        "palette": ["#0b0b12", "#7c3aed", "#22d3ee", "#f5f5f5"],
        "lighting": "cinematic lighting",
        "grade": {"contrast": 1.08, "saturation": 1.05, "gamma": 1.0},
        "negative": "deformed, watermark, text, logo, low quality",
    },
}

# Combined presets (e.g. the REG A test project mixes three).
def blend(keys: list[str], custom_style: str = "") -> dict:
    keys = [k for k in keys if k in PRESETS] or ["custom"]
    first = PRESETS[keys[0]]
    style = ", ".join(filter(None, [PRESETS[k]["style"] for k in keys] + [custom_style]))
    negs = {n.strip() for k in keys for n in PRESETS[k]["negative"].split(",")}
    # Anime + photoreal conflicts: drop the negatives that would fight the primary style
    if keys[0] == "anime_premium":
        negs.discard("anime")
        negs.discard("cartoon")
        negs.discard("cartoonish")
    return {
        "keys": keys,
        "label": " + ".join(PRESETS[k]["label"] for k in keys),
        "style": style,
        "palette": first["palette"],
        "lighting": "; ".join(PRESETS[k]["lighting"] for k in keys),
        "grade": first["grade"],
        "negative": ", ".join(sorted(n for n in negs if n)),
    }


LOCATIONS = {
    "street": "rain-slick inner-city street corner at night, corner store glow, worn brick walls",
    "apartment": "cramped studio apartment with a single laptop glowing, notebooks of plans on the wall",
    "rooftop": "city rooftop at dusk overlooking the skyline, water towers, wind",
    "subway": "late-night subway platform, flickering fluorescent lights",
    "animation_studio": "sleek animation production studio, rows of artists at drawing tablets, storyboards on glass walls",
    "agency": "modern digital media agency floor, giant LED wall of campaign dashboards and content thumbnails",
    "server_room": "glowing AI server room, violet light strips, data streams",
    "boardroom": "glass-walled top-floor boardroom, long black table, city skyline at night",
    "trading_floor": "capital markets trading floor, walls of tickers and charts, investors in tailored suits",
    "penthouse": "penthouse office with floor-to-ceiling windows over the city, art on the walls",
    "city_wide": "sweeping aerial view of a dense neon city at night, highways like veins of light",
    "stage": "concert stage with towering light rig and haze",
}

KEYWORD_LOCATIONS = [
    (r"street|block|corner|hood|hustl|grind|struggl|broke", "street"),
    (r"apartment|room|laptop|late night|midnight", "apartment"),
    (r"roof|sky|skyline|view", "rooftop"),
    (r"train|subway|metro", "subway"),
    (r"animat|anime|studio|cartoon|draw", "animation_studio"),
    (r"agency|digital|media|content|brand|viral", "agency"),
    (r"\bai\b|server|code|algorithm|machine", "server_room"),
    (r"board|meeting|ceo|exec|corporate", "boardroom"),
    (r"capital|market|stock|invest|equity|ipo|fund|trade|money|bank", "trading_floor"),
    (r"empire|penthouse|top floor|throne|king", "penthouse"),
    (r"city|town|metropolis", "city_wide"),
    (r"stage|crowd|concert|mic", "stage"),
]

CAMERA_LANGUAGE = {
    "low": ["slow_push_in", "drift_left", "slow_pull_out", "tilt_up"],
    "mid": ["push_in", "pan_right", "pan_left", "parallax", "tilt_up"],
    "high": ["fast_push_in", "whip_pan", "shake_push", "parallax", "zoom_punch"],
}
