"""Analyse the BATHTUB CEOs Higgsfield reference clips (free, local: ffmpeg + OpenCV + NumPy + Pillow).

Inputs : higgsfield/nexus-refs/ref-*.mp4 (downloaded from the founder's own Higgsfield jobs)
Outputs: higgsfield/nexus-refs/keyframes/*.jpg     reference keyframes (every 0.5 s)
         docs/nexus/reference-board.jpg             visual reference board (frames + palette + notes)
         docs/nexus/asset_manifest.json             per-clip colours, lighting, particles, silhouettes, assets
         higgsfield/nexus-refs/web/nexus-*.{mp4,webm,jpg} web loops + posters (muted, 960 px)

Measurements are heuristics on pixels, not a model's judgement: they say what the frames contain
(colour clusters, brightness gradients, bright-speck counts), and are labelled as such in the manifest.
"""
import json, pathlib, subprocess
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
REFS = ROOT / "higgsfield/nexus-refs"
KEY = REFS / "keyframes"; KEY.mkdir(parents=True, exist_ok=True)
DOCS = ROOT / "docs/nexus"; DOCS.mkdir(parents=True, exist_ok=True)
VID = ROOT / "higgsfield/nexus-refs/web"; VID.mkdir(parents=True, exist_ok=True)

CLIPS = {
    "arena": ("0960b02a-3053-41b1-922a-e83eb93dc2ee", "Simulation arena: Z (crimson, left) and J (cobalt, right) run tactical analysis overlays"),
    "presentation": ("ab9a7fc2-d21e-4f4d-8e51-a190470a22a5", "Dark glass and titanium presentation space: Z and J side by side, rotating hologram"),
    "contract": ("c5cb02a7-cb32-4a37-92a8-5e6ba3eb04c1", "Arena dissolves into the executive chamber; cyan holographic client seals a contract"),
}
TOKENS = {"crimson": (255, 23, 77), "electric-blue": (36, 123, 255), "holographic-cyan": (100, 229, 255),
          "obsidian": (8, 11, 18), "graphite": (18, 23, 34), "titanium": (37, 43, 54), "platinum": (233, 241, 255)}


def hexc(c): return "#%02X%02X%02X" % tuple(int(v) for v in c)


def frames(path, every=0.5):
    cap = cv2.VideoCapture(str(path)); fps = cap.get(cv2.CAP_PROP_FPS) or 24
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)); step = max(1, int(round(fps * every)))
    out, allf = [], []
    for i in range(n):
        ok, f = cap.read()
        if not ok: break
        allf.append(cv2.resize(f, (320, 180), interpolation=cv2.INTER_AREA))
        if i % step == 0: out.append((i / fps, f))
    cap.release()
    return out, allf, fps


def palette(imgs, k=8):
    px = np.concatenate([cv2.cvtColor(i, cv2.COLOR_BGR2RGB).reshape(-1, 3) for i in imgs]).astype(np.float32)
    px = px[np.random.default_rng(1).choice(len(px), min(len(px), 60000), replace=False)]
    _, lab, cen = cv2.kmeans(px, k, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5), 4, cv2.KMEANS_PP_CENTERS)
    share = np.bincount(lab.ravel(), minlength=k) / len(lab)
    order = np.argsort(-share)
    return [{"hex": hexc(cen[i]), "share": round(float(share[i]), 3)} for i in order]


def highlights(imgs, k=5):
    px = []
    for i in imgs:
        hsv = cv2.cvtColor(i, cv2.COLOR_BGR2HSV)
        m = (hsv[..., 2] > 170) & (hsv[..., 1] > 110)
        px.append(cv2.cvtColor(i, cv2.COLOR_BGR2RGB)[m])
    px = np.concatenate(px).astype(np.float32)
    if len(px) < k: return []
    px = px[np.random.default_rng(2).choice(len(px), min(len(px), 40000), replace=False)]
    _, lab, cen = cv2.kmeans(px, k, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5), 4, cv2.KMEANS_PP_CENTERS)
    share = np.bincount(lab.ravel(), minlength=k) / len(lab)
    return [{"hex": hexc(cen[i]), "share": round(float(share[i]), 3), "nearest_token": nearest(cen[i])} for i in np.argsort(-share)]


def nearest(c):
    return min(TOKENS, key=lambda t: np.linalg.norm(np.array(TOKENS[t]) - c))


def hue_energy(imgs):
    """Share of strongly saturated, bright pixels by hue family, and which half of frame each sits in."""
    tot = {"crimson": [0, 0], "blue": [0, 0], "cyan": [0, 0], "violet": [0, 0]}
    for i in imgs:
        hsv = cv2.cvtColor(i, cv2.COLOR_BGR2HSV); h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
        lit = (s > 120) & (v > 120); W = i.shape[1]
        fams = {"crimson": (h < 8) | (h > 168), "blue": (h >= 100) & (h < 125), "cyan": (h >= 82) & (h < 100), "violet": (h >= 125) & (h <= 168)}
        for k, m in fams.items():
            mm = lit & m
            tot[k][0] += int(mm[:, : W // 2].sum()); tot[k][1] += int(mm[:, W // 2:].sum())
    px = sum(i.shape[0] * i.shape[1] for i in imgs)
    return {k: {"share": round((l + r) / px, 4), "left_vs_right": "left" if l > r * 1.3 else "right" if r > l * 1.3 else "both"} for k, (l, r) in tot.items()}


def light_direction(imgs):
    """Brightness-weighted centroid of the top 5% luminance, relative to frame centre (x right+, y down+)."""
    xs, ys = [], []
    for i in imgs:
        g = cv2.cvtColor(i, cv2.COLOR_BGR2GRAY).astype(np.float32)
        t = np.percentile(g, 95); m = g >= t
        yy, xx = np.nonzero(m)
        if len(xx): xs.append(xx.mean() / g.shape[1] - .5); ys.append(yy.mean() / g.shape[0] - .5)
    x, y = float(np.mean(xs)), float(np.mean(ys))
    horiz = "left" if x < -.08 else "right" if x > .08 else "centre"
    vert = "top" if y < -.08 else "bottom" if y > .08 else "middle"
    return {"key_light_from": f"{vert}-{horiz}", "centroid": [round(x, 3), round(y, 3)], "method": "top-5% luminance centroid"}


def particles(allf):
    """Bright small specks per frame (blob detector on tophat of luminance)."""
    counts = []
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    for f in allf[::3]:
        g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
        th = cv2.morphologyEx(g, cv2.MORPH_TOPHAT, k)
        _, b = cv2.threshold(th, 40, 255, cv2.THRESH_BINARY)
        n, _, st, _ = cv2.connectedComponentsWithStats(b)
        counts.append(int(((st[1:, cv2.CC_STAT_AREA] >= 1) & (st[1:, cv2.CC_STAT_AREA] <= 12)).sum()))
    motion = float(np.mean([np.abs(allf[i].astype(np.int16) - allf[i - 1]).mean() for i in range(1, len(allf))]))
    return {"specks_per_frame_mean": round(float(np.mean(counts)), 1), "specks_per_frame_max": int(max(counts)),
            "mean_frame_difference": round(motion, 2), "method": "tophat bright-speck count at 320x180"}


def silhouettes(f):
    """Dark figure masses against lit backgrounds: largest dark connected regions in the mid frame."""
    g = cv2.cvtColor(cv2.resize(f, (320, 180)), cv2.COLOR_BGR2GRAY)
    _, d = cv2.threshold(g, 45, 255, cv2.THRESH_BINARY_INV)
    d = cv2.morphologyEx(d, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, _, st, _ = cv2.connectedComponentsWithStats(d)
    out = []
    for i in np.argsort(-st[1:, cv2.CC_STAT_AREA])[:4] + 1:
        x, y, w, h, a = st[i]
        if a < 300: continue
        out.append({"bbox_pct": [round(x / 3.2, 1), round(y / 1.8, 1), round(w / 3.2, 1), round(h / 1.8, 1)], "aspect_h_over_w": round(h / max(w, 1), 2)})
    return out


def materials(pal):
    names = []
    for p in pal:
        r, g, b = [int(p["hex"][i:i + 2], 16) for i in (1, 3, 5)]
        mx, mn = max(r, g, b), min(r, g, b); s = (mx - mn) / (mx + 1e-3)
        if mx < 40: names.append("obsidian / black ceramic")
        elif s < .18 and mx < 140: names.append("titanium / graphite metal")
        elif s < .18: names.append("silver highlight / glass reflection")
        elif r > b and r > g: names.append("crimson emissive")
        elif b > r: names.append("cobalt or cyan emissive")
        else: names.append("warm accent")
    return sorted(set(names))


def web_loop(src, name):
    base = VID / f"nexus-{name}"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-an", "-vf", "scale=960:-2,fps=24", "-c:v", "libx264", "-preset", "slow",
                    "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart", f"{base}.mp4"], check=True)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-an", "-vf", "scale=960:-2,fps=24", "-c:v", "libvpx-vp9", "-b:v", "0",
                    "-crf", "40", "-row-mt", "1", f"{base}.webm"], check=True)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", "2.5", "-i", str(src), "-frames:v", "1", "-vf", "scale=960:-2", "-q:v", "4", f"{base}.jpg"], check=True)
    return {k: f"higgsfield/nexus-refs/web/nexus-{name}.{k}" for k in ("mp4", "webm", "jpg")}


manifest = {"generated_by": "scripts/analyze-nexus-refs.py", "note": "Pixel measurements (heuristics), not semantic labels. Character continuity notes come from the founder's own Higgsfield prompts.",
            "characters": {
                "Z": "38, East Asian, swept-back black micro-braids in a ponytail with crimson threads, mole on his left cheek; charcoal asymmetric wrap long coat, oxblood-crimson lining and piping, white P insignia; crimson aura.",
                "J": "22, Black, ~200 ear-length two-strand micro twists, low taper, clear cheeks; cropped charcoal moto jacket, cobalt lining and piping, graphite shoulder panels, white P insignia; electric-blue aura.",
                "AI assistant": "Faceless translucent cyan holographic humanoid; no facial features.",
                "rule": "Equal executives: same height, same eye level, equal framing. Never alter faces, hair, proportions or costume; use the approved video/image layers, never substitute models."},
            "tokens": {k: hexc(v) for k, v in TOKENS.items()}, "clips": {}}
board_rows = []
for name, (job, desc) in CLIPS.items():
    src = REFS / f"ref-{name}.mp4"
    keys, allf, fps = frames(src)
    imgs = [cv2.resize(f, (480, 270)) for _, f in keys]
    for t, f in keys:
        cv2.imwrite(str(KEY / f"{name}-{t:04.1f}s.jpg"), cv2.resize(f, (640, 360)), [cv2.IMWRITE_JPEG_QUALITY, 82])
    pal = palette(imgs)
    clip = {"higgsfield_job": job, "description": desc, "fps": fps, "seconds": round(len(allf) / fps, 2), "size": "1280x720",
            "dominant_palette": pal, "highlight_palette": highlights(imgs), "hue_energy": hue_energy(imgs),
            "lighting": light_direction(imgs), "particles": particles(allf), "silhouettes_mid_frame": silhouettes(keys[len(keys) // 2][1]),
            "materials_inferred": materials(pal), "web": web_loop(src, name),
            "keyframes": [f"higgsfield/nexus-refs/keyframes/{name}-{t:04.1f}s.jpg" for t, _ in keys]}
    manifest["clips"][name] = clip
    board_rows.append((name, desc, [cv2.cvtColor(i, cv2.COLOR_BGR2RGB) for i in imgs[::2][:5]], pal, clip))

(DOCS / "asset_manifest.json").write_text(json.dumps(manifest, indent=2))

# reference board
TW, TH, PAD = 384, 216, 24
W = PAD + 5 * (TW + 12) + 300
H = 120 + len(board_rows) * (TH + 110) + 80
board = Image.new("RGB", (W, H), (8, 11, 18)); d = ImageDraw.Draw(board)
try:
    F = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 30); f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 16)
except OSError:
    F = f = ImageFont.load_default()
d.text((PAD, 30), "BATHTUB CEOs — EXECUTIVE NEXUS · reference board", fill=(233, 241, 255), font=F)
d.text((PAD, 72), "Source: founder's Higgsfield clips. Pixel analysis only (k-means palette, luminance centroid, speck count).", fill=(161, 170, 187), font=f)
y = 120
for name, desc, ims, pal, clip in board_rows:
    d.text((PAD, y), f"{name.upper()} — {desc}", fill=(233, 241, 255), font=f)
    for j, im in enumerate(ims):
        board.paste(Image.fromarray(im).resize((TW, TH)), (PAD + j * (TW + 12), y + 26))
    x0 = PAD + 5 * (TW + 12)
    for j, p in enumerate(pal[:8]):
        c = tuple(int(p["hex"][i:i + 2], 16) for i in (1, 3, 5))
        d.rectangle([x0, y + 26 + j * 26, x0 + 40, y + 48 + j * 26], fill=c)
        d.text((x0 + 50, y + 28 + j * 26), f'{p["hex"]}  {p["share"] * 100:.0f}%', fill=(161, 170, 187), font=f)
    he = clip["hue_energy"]; li = clip["lighting"]; pa = clip["particles"]
    d.text((PAD, y + TH + 36), f'key light: {li["key_light_from"]}   crimson {he["crimson"]["share"] * 100:.1f}% ({he["crimson"]["left_vs_right"]})   blue {he["blue"]["share"] * 100:.1f}% ({he["blue"]["left_vs_right"]})   cyan {he["cyan"]["share"] * 100:.1f}%   specks/frame {pa["specks_per_frame_mean"]}',
           fill=(100, 229, 255), font=f)
    y += TH + 110
x = PAD
for k, v in TOKENS.items():
    d.rectangle([x, y, x + 34, y + 34], fill=v, outline=(60, 66, 80)); d.text((x + 42, y + 8), k, fill=(161, 170, 187), font=f); x += 180
board.save(DOCS / "reference-board.jpg", quality=86)
print(json.dumps({n: {"palette": [p["hex"] for p in c["dominant_palette"][:5]], "light": c["lighting"]["key_light_from"], "hue": {k: v["share"] for k, v in c["hue_energy"].items()}, "specks": c["particles"]["specks_per_frame_mean"]} for n, c in manifest["clips"].items()}, indent=1))
for p in sorted(VID.glob("nexus-*")): print(p.name, p.stat().st_size // 1024, "KB")
