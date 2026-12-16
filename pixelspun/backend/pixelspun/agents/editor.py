"""AGENT 06 — Autonomous video editor (Python + FFmpeg).

Stills are animated with camera moves (zoompan), beat/bass-reactive zoom punches and
brightness pulses, baked head transitions (flash / dip / glitch / zoom punch), speed-ramped
easing, pseudo-parallax, per-preset colour grade, ASS animated typography (titles, lyric
captions, credits) and the ORIGINAL song audio. Cuts land on exact frame boundaries derived
from beat-aligned scene timestamps, so the master is exactly as long as the song.

This is motion-graphics animation of AI stills — not native AI video — and is labelled so.
"""
from __future__ import annotations

import hashlib
import json
import os
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageStat

from .. import config, db, media
from .analysis import load

RES = {"1080p": (1920, 1080), "720p": (1280, 720)}


def _ease(p: str) -> str:
    return f"(({p})*({p})*(3-2*({p})))"


def motion_expr(move: str, n: int, fps: int, hits: list[float], head_punch: bool) -> tuple[str, str, str]:
    P = f"(on/{max(n - 1, 1)})"
    E = _ease(P)
    T = f"(on/{fps})"
    punch = "+".join(f"if(gte({T},{h:.3f}),0.045*exp(-({T}-{h:.3f})*10),0)" for h in hits[:12]) or "0"
    if head_punch:
        punch += f"+0.12*exp(-{T}*8)"
    cx, cy = "(iw/2-iw/zoom/2)", "(ih/2-ih/zoom/2)"
    if move == "slow_push_in":
        z, x, y = f"1.0+0.07*{E}", cx, cy
    elif move == "push_in":
        z, x, y = f"1.0+0.14*{E}", cx, cy
    elif move == "fast_push_in":  # speed ramp: accelerating push
        z, x, y = f"1.0+0.24*{P}*{P}*{P}", cx, cy
    elif move == "slow_pull_out":
        z, x, y = f"1.12-0.1*{E}", cx, cy
    elif move in ("pan_right", "drift_left", "pan_left", "whip_pan"):
        z = "1.16"
        if move == "pan_right":
            x = f"(iw-iw/zoom)*{E}"
        elif move == "pan_left":
            x = f"(iw-iw/zoom)*(1-{E})"
        elif move == "drift_left":
            x = f"(iw-iw/zoom)*(0.8-0.5*{E})"
        else:  # whip: 80% of travel in the first 20% of the shot, then settle (speed ramp)
            x = f"(iw-iw/zoom)*(1-min(1,{P}*4)*0.8-0.2*{P})"
        y = cy
    elif move == "tilt_up":
        z, x, y = "1.16", cx, f"(ih-ih/zoom)*(1-{E})"
    elif move == "shake_push":
        z = f"1.08+0.1*{E}"
        x, y = f"{cx}+sin(on*1.9)*6", f"{cy}+cos(on*2.3)*5"
    elif move == "zoom_punch":
        z, x, y = f"1.06+0.04*{E}", cx, cy
    else:
        z, x, y = f"1.0+0.1*{E}", cx, cy
    return f"({z})+({punch})", x, y


def _parallax_mask(w: int, h: int, path: Path) -> Path:
    if not path.exists():
        m = Image.new("L", (w, h), 0)
        ImageDraw.Draw(m).ellipse([w * 0.18, h * 0.08, w * 0.82, h * 1.15], fill=255)
        m.filter(ImageFilter.GaussianBlur(w / 18)).save(path)
    return path


def transition_filters(trans: str, is_last: bool, dur: float) -> list[str]:
    f = []
    if trans == "flash":
        f.append("fade=t=in:st=0:d=0.3:color=white")
    elif trans == "dip":
        f.append("fade=t=in:st=0:d=0.45")
    elif trans == "glitch":
        f.append("rgbashift=rh=14:bh=-14:gv=6:enable='lt(t,0.22)'")
        f.append("noise=alls=40:allf=t:enable='lt(t,0.22)'")
    if is_last:
        f.append(f"fade=t=out:st={max(dur - 1.5, 0):.3f}:d=1.5")
    return f


def render_scene_clip(scene: dict, img: Path, out: Path, w: int, h: int, fps: int, is_last: bool) -> int:
    f0, f1 = round(scene["start"] * fps), round(scene["end"] * fps)
    n = max(f1 - f0, 1)
    dur = n / fps
    hits = json.loads(scene["bass_hits"] or "[]")
    z, x, y = motion_expr(scene["camera_move"], n, fps, hits, scene["transition"] == "zoom_punch")
    pulse = "+".join(f"0.05*exp(-(t-{hh:.3f})*12)*gte(t,{hh:.3f})" for hh in hits[:12]) or "0"
    up_w, up_h = int(w * 1.5) // 2 * 2, int(h * 1.5) // 2 * 2
    tail = [f"eq=brightness='{pulse}':eval=frame"] + transition_filters(scene["transition"], is_last, dur) + ["format=yuv420p"]
    if scene["camera_move"] == "parallax":
        mask = _parallax_mask(w, h, config.DATA_DIR / "renders" / f"mask_{w}x{h}.png")
        P = f"(on/{max(n - 1, 1)})"
        fc = (f"[0:v]scale={up_w}:{up_h}:force_original_aspect_ratio=increase,crop={up_w}:{up_h},split[a][b];"
              f"[a]zoompan=z='1.1':x='(iw-iw/zoom)*(0.65-0.3*{P})':y='(ih-ih/zoom)/2':d={n}:s={w}x{h}:fps={fps},gblur=sigma=2[bg];"
              f"[b]zoompan=z='1.22':x='(iw-iw/zoom)*(0.25+0.5*{P})':y='(ih-ih/zoom)/2':d={n}:s={w}x{h}:fps={fps}[fg];"
              f"[1:v]scale={w}:{h},format=gray,loop=loop={n}:size=1[m];[fg][m]alphamerge[fgm];"
              f"[bg][fgm]overlay=0:0:shortest=1,{','.join(tail)}[v]")
        media.ffmpeg("-i", str(img), "-i", str(mask), "-filter_complex", fc, "-map", "[v]", "-frames:v", str(n), "-r", str(fps),
                     "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", str(out))
    else:
        vf = (f"scale={up_w}:{up_h}:force_original_aspect_ratio=increase,crop={up_w}:{up_h},"
              f"zoompan=z='{z}':x='{x}':y='{y}':d={n}:s={w}x{h}:fps={fps}," + ",".join(tail))
        media.ffmpeg("-i", str(img), "-vf", vf, "-frames:v", str(n), "-r", str(fps), "-c:v", "libx264", "-preset", "veryfast",
                     "-crf", "17", str(out))
    return n


def _ass_time(t: float) -> str:
    t = max(t, 0)
    return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"


def _srt_time(t: float) -> str:
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms % 3600000 // 60000:02d}:{ms % 60000 // 1000:02d},{ms % 1000:03d}"


def _esc(s: str) -> str:
    return s.replace("\\", "").replace("{", "(").replace("}", ")").replace("\n", " ")


def write_subtitles(project: dict, song: dict, ana: dict, out_dir: Path, w: int, h: int, captions: bool) -> tuple[Path, Path]:
    accent = "&H00F63B7C&"  # violet #7C3AED in ASS BGR
    fs = int(h / 15)
    hdr = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {w}
PlayResY: {h}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Title,Inter Display,{int(fs * 1.9)},&H00FFFFFF,&H00FFFFFF,{accent},&H96000000,1,0,0,0,100,100,6,0,1,0,6,5,60,60,60,1
Style: Sub,Inter Display,{int(fs * 0.62)},&H00E9D5FF,&H00FFFFFF,&H00000000,&H96000000,0,0,0,0,100,100,14,0,1,0,3,5,60,60,60,1
Style: Lyric,Inter Display,{int(fs * 0.72)},&H00FFFFFF,&H00FFFFFF,&H00000000,&HA0000000,1,0,0,0,100,100,1,0,1,3,2,2,120,120,{int(h * 0.07)},1
Style: Brand,Inter Display,{int(fs * 0.38)},&H40FFFFFF,&H00FFFFFF,&H00000000,&H00000000,1,0,0,0,100,100,8,0,1,0,0,7,40,40,34,1
Style: Credits,Inter Display,{int(fs * 0.5)},&H00FFFFFF,&H00FFFFFF,&H00000000,&H96000000,0,0,0,0,100,100,4,0,1,0,2,5,60,60,60,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    D = ana["duration"]
    artist = _esc(song["artist_name"] or "")
    title = _esc(song["title"]).upper()
    ev = []
    # Opening titles with animated typography (scale-in + letter-spacing settle)
    ev.append(f"Dialogue: 2,{_ass_time(0.25)},{_ass_time(min(4.2, D * 0.3))},Title,,0,0,0,,{{\\fad(250,450)\\fscx130\\fscy130\\fsp30\\t(0,600,\\fscx100\\fscy100\\fsp6)\\blur2\\t(0,400,\\blur0)}}{title}")
    ev.append(f"Dialogue: 2,{_ass_time(0.7)},{_ass_time(min(4.2, D * 0.3))},Sub,,0,0,0,,{{\\fad(300,450)\\pos({w // 2},{int(h * 0.62)})}}{artist.upper()}")
    # Persistent artist branding
    ev.append(f"Dialogue: 1,{_ass_time(4.5)},{_ass_time(max(D - 6, 4.6))},Brand,,0,0,0,,{artist.upper()}  ·  {title}")
    srt = []
    for i, seg in enumerate(ana["lyrics"]["segments"]):
        st, en = seg["start"], min(seg["end"], D)
        srt.append(f"{i + 1}\n{_srt_time(st)} --> {_srt_time(en)}\n{seg['text']}\n")
        if captions and st > 4.2 and en < D - 5:
            ev.append(f"Dialogue: 3,{_ass_time(st)},{_ass_time(en)},Lyric,,0,0,0,,{{\\fad(120,160)\\fscx92\\fscy92\\t(0,180,\\fscx100\\fscy100)}}{_esc(seg['text'])}")
    # Closing credits
    cs = max(D - 5.0, D * 0.8)
    provs = db.q("SELECT DISTINCT provider FROM visual_assets WHERE project_id=? AND kind='scene_image'", (project["id"],))
    pv = ", ".join(sorted({r["provider"] for r in provs})) or "n/a"
    credit = f"{artist}  —  {_esc(song['title'])}\\NMusic: {artist}\\NVisuals: AI stills ({pv}) animated with motion graphics\\NEdited by PixelSpun agents"
    ev.append(f"Dialogue: 2,{_ass_time(cs)},{_ass_time(D)},Credits,,0,0,0,,{{\\fad(500,600)}}{credit}")
    ass = out_dir / "typography.ass"
    ass.write_text(hdr + "\n".join(ev) + "\n")
    srtp = out_dir / "lyrics.srt"
    srtp.write_text("\n".join(srt))
    return ass, srtp


def _windows(ana: dict, length: float, count: int) -> list[float]:
    D = ana["duration"]
    if D <= length:
        return [0.0]
    curve = ana["energy_curve"]
    cands = sorted({0.0, *[d for d in ana["downbeats"] + ana["beats"] if d + length <= D]})

    def score(s: float) -> float:
        v = [e for t, e in curve if s <= t <= s + length]
        return sum(v) / len(v) if v else 0

    ranked = sorted(cands, key=score, reverse=True)
    picks: list[float] = []
    for s in ranked:
        if all(abs(s - p) >= length * 0.75 for p in picks):
            picks.append(s)
        if len(picks) == count:
            break
    for s in ranked:  # allow overlap if song too short for distinct windows
        if len(picks) == count:
            break
        if s not in picks:
            picks.append(s)
    return sorted(picks)


def _thumbnail(project: dict, song: dict, out: Path) -> Path:
    rows = db.q("""SELECT a.path, s.section, a.native_ai FROM scenes s JOIN visual_assets a ON a.id=s.asset_id
                   WHERE s.project_id=? ORDER BY a.native_ai DESC""", (project["id"],))
    best, best_score = None, -1.0
    for r in rows:
        im = Image.open(config.DATA_DIR / r["path"]).convert("RGB").resize((320, 180))
        sat = ImageStat.Stat(im.convert("HSV")).mean[1]
        sharp = ImageStat.Stat(im.convert("L").filter(ImageFilter.FIND_EDGES)).mean[0]
        sc = sat * 0.6 + sharp * 2 + (40 if r["section"] == "chorus" else 0) + (80 if r["native_ai"] else 0)
        if sc > best_score:
            best, best_score = r["path"], sc
    base = Image.open(config.DATA_DIR / best).convert("RGB") if best else Image.new("RGB", (1280, 720), "#0b0b12")
    base = base.resize((1280, 720), Image.LANCZOS)
    grad = Image.new("L", (1280, 720))
    gd = ImageDraw.Draw(grad)
    for yy in range(720):
        gd.line([(0, yy), (1280, yy)], fill=int(max(0, (yy - 300) / 420) * 210))
    base = Image.composite(Image.new("RGB", (1280, 720), "#05030a"), base, grad)
    d = ImageDraw.Draw(base)
    title = song["title"].upper()
    size = 120
    while size > 40:
        font = ImageFont.truetype(config.FONT_DISPLAY, size)
        if d.textlength(title, font=font) < 1180:
            break
        size -= 6
    d.text((52, 560), title, font=font, fill="white", stroke_width=4, stroke_fill="#7c3aed", anchor="ls")
    d.text((56, 640), (song["artist_name"] or "").upper(), font=ImageFont.truetype(config.FONT_BODY, 40), fill="#e9d5ff", anchor="ls")
    d.rectangle([52, 660, 252, 668], fill="#7c3aed")
    base.save(out, quality=92)
    return out


def _record(project_id: int, output: str, path: Path, t0: float, status: str = "done", detail: str = "") -> None:
    db.ex("INSERT INTO render_jobs(project_id,output,path,status,detail,duration_s) VALUES(?,?,?,?,?,?)",
          (project_id, output, str(path.relative_to(config.DATA_DIR)), status, detail, round(time.time() - t0, 2)))
    db.emit(project_id, "render", output=output, status=status)


def edit_project(project_id: int, progress=None) -> dict:
    p = db.q1("SELECT * FROM video_projects WHERE id=?", (project_id,))
    song = db.q1("SELECT s.*, a.name artist_name FROM songs s LEFT JOIN artists a ON a.id=s.artist_id WHERE s.id=?", (p["song_id"],))
    ana = load(song)
    t = json.loads(p["treatment_json"])
    w, h = RES.get(p["resolution"], RES["1080p"])
    fps = config.FPS
    out_dir = config.DATA_DIR / "renders" / f"p{project_id}"
    clips_dir = out_dir / "scenes"
    clips_dir.mkdir(parents=True, exist_ok=True)
    scenes = db.q("""SELECT s.*, a.path asset_path FROM scenes s LEFT JOIN visual_assets a ON a.id=s.asset_id
                     WHERE s.project_id=? ORDER BY s.idx""", (project_id,))
    missing = [s["idx"] for s in scenes if not s["asset_path"]]
    if missing:
        raise RuntimeError(f"Scenes without visuals: {missing}")

    t0 = time.time()
    done = [0]

    def one(s: dict) -> Path:
        is_last = s["idx"] == len(scenes) - 1
        key = hashlib.sha1(json.dumps([s["asset_id"], s["start"], s["end"], s["camera_move"], s["transition"], s["bass_hits"],
                                       w, h, fps, is_last]).encode()).hexdigest()[:12]
        clip = clips_dir / f"scene_{s['idx']:03d}_{key}.mp4"   # checkpoint: unchanged scenes are not re-rendered
        if clip.exists() and clip.stat().st_size > 0:
            done[0] += 1
            return clip
        for old in clips_dir.glob(f"scene_{s['idx']:03d}_*.mp4"):
            old.unlink()
        render_scene_clip(s, config.DATA_DIR / s["asset_path"], clip, w, h, fps, is_last)
        done[0] += 1
        if progress:
            progress(done[0], len(scenes))
        return clip

    with ThreadPoolExecutor(max_workers=max(1, (os.cpu_count() or 2) // 2)) as pool:
        clips = list(pool.map(one, scenes))
    expected_frames = round(ana["duration"] * fps)
    total = sum(round(s["end"] * fps) - round(s["start"] * fps) for s in scenes)
    lst = out_dir / "concat.txt"
    lst.write_text("".join(f"file '{c.resolve()}'\n" for c in clips))
    timeline = out_dir / "timeline.mp4"
    media.ffmpeg("-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(timeline))

    ass, srt = write_subtitles(p, song, ana, out_dir, w, h, bool(p["captions"]))
    g = t["aesthetic"]["grade"]
    grade = (f"eq=contrast={g['contrast']}:saturation={g['saturation']}:gamma={g['gamma']},"
             f"vignette=PI/5")
    master = out_dir / f"master_{w}x{h}.mp4"
    audio = config.DATA_DIR / song["file_path"]
    media.ffmpeg("-i", str(timeline), "-i", str(audio), "-filter_complex",
                 f"[0:v]{grade},ass={ass}:fontsdir=/usr/share/fonts/opentype/inter,format=yuv420p[v]",
                 "-map", "[v]", "-map", "1:a:0", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-profile:v", "high", "-maxrate", "16M", "-bufsize", "32M",
                 "-pix_fmt", "yuv420p", "-r", str(fps), "-c:a", "aac", "-b:a", "320k", "-ar", "48000",
                 "-t", f"{ana['duration']:.3f}", "-movflags", "+faststart", str(master))
    _record(project_id, "master_16x9", master, t0, detail=f"{w}x{h}@{fps} frames_expected={expected_frames} frames_timeline={total}")

    outputs = {"master_16x9": str(master.relative_to(config.DATA_DIR)), "srt": str(srt.relative_to(config.DATA_DIR))}

    def reframe(name: str, ow: int, oh: int) -> Path:
        t1 = time.time()
        o = out_dir / f"{name}_{ow}x{oh}.mp4"
        fc = (f"[0:v]split[a][b];[a]scale={ow}:{oh}:force_original_aspect_ratio=increase,crop={ow}:{oh},boxblur=24:2,eq=brightness=-0.12[bg];"
              f"[b]scale={ow}:-2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,format=yuv420p[v]")
        media.ffmpeg("-i", str(master), "-filter_complex", fc, "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "veryfast",
                     "-crf", "20", "-c:a", "copy", "-movflags", "+faststart", str(o))
        _record(project_id, name, o, t1)
        outputs[name] = str(o.relative_to(config.DATA_DIR))
        return o

    vertical = reframe("vertical_9x16", 1080, 1920)
    reframe("square_1x1", 1080, 1080)

    def cut(src: Path, name: str, start: float, length: float) -> None:
        t1 = time.time()
        L = min(length, ana["duration"] - start)
        o = out_dir / f"{name}.mp4"
        media.ffmpeg("-ss", f"{start:.3f}", "-i", str(src), "-t", f"{L:.3f}", "-af",
                     f"afade=t=in:st=0:d=0.25,afade=t=out:st={max(L - 0.6, 0):.3f}:d=0.6",
                     "-vf", f"fade=t=in:st=0:d=0.2,fade=t=out:st={max(L - 0.5, 0):.3f}:d=0.5",
                     "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", "-b:a", "256k",
                     "-movflags", "+faststart", str(o))
        _record(project_id, name, o, t1, detail=f"start={start:.2f}s len={L:.2f}s")
        outputs[name] = str(o.relative_to(config.DATA_DIR))

    for L in (15, 30):
        for k, st in enumerate(_windows(ana, L, 3)):
            cut(vertical, f"clip_{L}s_{k + 1}", st, L)
    cut(master, "highlight_60s", _windows(ana, 60, 1)[0], 60)

    thumb = out_dir / "thumbnail_1280x720.jpg"
    _thumbnail(p, song, thumb)
    outputs["thumbnail"] = str(thumb.relative_to(config.DATA_DIR))
    db.ex("UPDATE video_projects SET master_path=?, outputs_json=?, updated_at=datetime('now') WHERE id=?",
          (outputs["master_16x9"], json.dumps(outputs), project_id))
    return outputs
