"""AGENT 02 — Music intelligence: tempo, beats, downbeats, bass hits, sections, lyrics, energy.

Everything here is measured from the audio with librosa / faster-whisper. Section labels
(verse/chorus/bridge...) and emotion words are *estimates* derived from repetition and
energy, and are marked as such in the output file.
"""
from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

import librosa
import numpy as np

from .. import config, db

MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def _key(chroma: np.ndarray) -> tuple[str, str, float]:
    prof = chroma.mean(axis=1)
    best = ("C", "major", -1.0)
    for i in range(12):
        for mode, tpl in (("major", MAJOR), ("minor", MINOR)):
            c = float(np.corrcoef(prof, np.roll(tpl, i))[0, 1])
            if c > best[2]:
                best = (KEYS[i], mode, c)
    return best


def transcribe(path: Path, model_name: str | None = None) -> dict:
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        return {"available": False, "segments": [], "error": "faster-whisper not installed"}
    try:
        model = WhisperModel(model_name or config.WHISPER_MODEL, device="cpu", compute_type="int8")
        # decode with ffmpeg ourselves (avoids PyAV version issues); 16 kHz mono float32
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                             capture_output=True, check=True).stdout
        audio = np.frombuffer(raw, dtype=np.float32).copy()
        segs, info = model.transcribe(audio, vad_filter=True, word_timestamps=True, beam_size=1)
        out = []
        for s in segs:
            if s.no_speech_prob > 0.6 or s.avg_logprob < -1.0 or not s.text.strip():
                continue
            out.append({"start": round(s.start, 3), "end": round(s.end, 3), "text": s.text.strip(),
                        "words": [{"w": w.word, "s": round(w.start, 3), "e": round(w.end, 3)} for w in (s.words or [])]})
        return {"available": True, "model": model_name or config.WHISPER_MODEL, "language": info.language,
                "language_probability": round(info.language_probability, 3), "segments": out}
    except Exception as e:  # noqa: BLE001
        return {"available": False, "segments": [], "error": f"{type(e).__name__}: {e}"}


def _manual_lines(text: str) -> list[str]:
    return [ln.strip() for ln in text.splitlines() if ln.strip() and not re.match(r"^\[.*\]$", ln.strip())]


def analyze_song(song_id: int, whisper_model: str | None = None) -> dict:
    song = db.q1("SELECT * FROM songs WHERE id=?", (song_id,))
    path = config.DATA_DIR / song["file_path"]
    y, sr = librosa.load(str(path), sr=22050, mono=True)
    duration = len(y) / sr
    hop = 512

    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop)
    tempo, beat_frames = librosa.beat.beat_track(onset_envelope=onset_env, sr=sr, hop_length=hop)
    tempo = float(np.atleast_1d(tempo)[0])
    beats = librosa.frames_to_time(beat_frames, sr=sr, hop_length=hop)

    # Low band (kick/bass) onset envelope
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=hop))
    freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)
    low = S[freqs < 150].sum(axis=0)
    low_flux = np.maximum(0, np.diff(low, prepend=low[:1]))
    low_flux = low_flux / (low_flux.max() + 1e-9)
    # Downbeat phase: which beat-of-4 has the strongest low-band accent
    if len(beat_frames) >= 8:
        bf = np.clip(beat_frames, 0, len(low_flux) - 1)
        phase = int(np.argmax([low_flux[bf[p::4]].mean() for p in range(4)]))
    else:
        phase = 0
    downbeats = beats[phase::4]

    bass_frames = librosa.onset.onset_detect(onset_envelope=low_flux, sr=sr, hop_length=hop, units="frames")
    thr = np.percentile(low_flux[bass_frames], 70) if len(bass_frames) else 1
    bass_hits = [round(float(t), 3) for f, t in zip(bass_frames, librosa.frames_to_time(bass_frames, sr=sr, hop_length=hop)) if low_flux[f] >= thr]

    rms = librosa.feature.rms(y=y, hop_length=hop)[0]
    times = librosa.frames_to_time(np.arange(len(rms)), sr=sr, hop_length=hop)
    voc_band = S[(freqs > 300) & (freqs < 3400)].sum(axis=0) / (S.sum(axis=0) + 1e-9)

    # Sections via agglomerative clustering on beat-synchronous chroma+MFCC
    chroma = librosa.feature.chroma_cqt(y=y, sr=sr, hop_length=hop)
    mfcc = librosa.feature.mfcc(y=y, sr=sr, hop_length=hop, n_mfcc=13)
    if len(beat_frames) > 16:
        feat = librosa.util.sync(np.vstack([librosa.util.normalize(chroma, axis=0), librosa.util.normalize(mfcc, axis=1)]), beat_frames)
        k = int(np.clip(round(duration / 11), 3, 18))
        bounds_beats = librosa.segment.agglomerative(feat, k)
        sb = [0.0] + [float(beats[min(b, len(beats) - 1)]) for b in bounds_beats if b > 0] + [duration]
    else:
        sb = [0.0, duration]
    sb = sorted(set(round(x, 3) for x in sb))
    sections = []
    for a, b in zip(sb[:-1], sb[1:]):
        if b - a < 1.0 and sections:
            sections[-1]["end"] = b
            continue
        m = (times >= a) & (times < b)
        cm = (librosa.frames_to_time(np.arange(chroma.shape[1]), sr=sr, hop_length=hop))
        cmask = (cm >= a) & (cm < b)
        sections.append({"start": a, "end": b, "energy": float(rms[m].mean()) if m.any() else 0.0,
                         "vocal_band": float(voc_band[m].mean()) if m.any() else 0.0,
                         "chroma": chroma[:, cmask].mean(axis=1) if cmask.any() else np.zeros(12)})
    emax = max(s["energy"] for s in sections) or 1.0
    for s in sections:
        s["energy_norm"] = round(s["energy"] / emax, 3)

    # Group repeated sections by chroma similarity
    groups: list[list[int]] = []
    for i, s in enumerate(sections):
        for g in groups:
            c = sections[g[0]]["chroma"]
            sim = float(np.dot(c, s["chroma"]) / (np.linalg.norm(c) * np.linalg.norm(s["chroma"]) + 1e-9))
            if sim > 0.97:
                g.append(i)
                break
        else:
            groups.append([i])

    # merge adjacent sections that belong to the same group
    merged: list[dict] = []
    for i, s in enumerate(sections):
        g = next(gi for gi, gg in enumerate(groups) if i in gg)
        if merged and merged[-1]["_g"] == g:
            m0 = merged[-1]
            w0, w1 = m0["end"] - m0["start"], s["end"] - s["start"]
            for key in ("energy", "vocal_band", "energy_norm"):
                m0[key] = (m0[key] * w0 + s[key] * w1) / (w0 + w1)
            m0["end"] = s["end"]
        else:
            merged.append({**s, "_g": g})
    sections = merged
    groups = [[i for i, s in enumerate(sections) if s["_g"] == g] for g in sorted({s["_g"] for s in sections})]

    lyr = transcribe(path, whisper_model)
    segs = lyr["segments"]
    lyrics_source = "whisper" if segs else "none"
    if song.get("lyrics_manual"):
        lines = _manual_lines(song["lyrics_manual"])
        if segs and lines:
            # keep whisper timing, use the artist's own words (sequential mapping)
            n = len(segs)
            for i, seg in enumerate(segs):
                lo, hi = int(i * len(lines) / n), max(int((i + 1) * len(lines) / n), int(i * len(lines) / n) + 1)
                seg["whisper_text"] = seg["text"]
                seg["text"] = " / ".join(lines[lo:hi])
            lyrics_source = "manual+whisper_timing"
        elif lines:
            lyrics_source = "manual_estimated_timing"

    def has_words(a: float, b: float) -> bool:
        return any(sg["start"] < b and sg["end"] > a for sg in segs)

    med_e = float(np.median([s["energy_norm"] for s in sections]))
    vb = np.array([s["vocal_band"] for s in sections])
    vb_n = (vb - vb.min()) / (np.ptp(vb) + 1e-9) if len(vb) else vb
    chorus_group = None
    rep = [g for g in groups if len(g) >= 2
           and np.mean([sections[i]["energy_norm"] for i in g]) >= np.median([x["energy_norm"] for x in sections])
           and sum(sections[i]["end"] - sections[i]["start"] for i in g) < 0.6 * duration]
    if rep:
        chorus_group = max(rep, key=lambda g: np.mean([sections[i]["energy_norm"] for i in g]))
    n = len(sections)
    for i, s in enumerate(sections):
        s["vocal_intensity"] = round(float(vb_n[i]) * s["energy_norm"], 3) if len(vb_n) else 0.0
        if i == 0 and n > 2 and s["energy_norm"] < med_e and s["end"] < 25:
            label = "intro"
        elif i == n - 1 and n > 2 and s["energy_norm"] < med_e:
            label = "outro"
        elif chorus_group and i in chorus_group:
            label = "chorus"
        elif segs and not has_words(s["start"], s["end"]):
            label = "instrumental"
        elif (not chorus_group or i not in chorus_group) and len(next(g for g in groups if i in g)) == 1 and 0.55 < s["start"] / duration < 0.88:
            label = "bridge"
        else:
            label = "verse"
        s["label"] = label
        s["group"] = next(gi for gi, g in enumerate(groups) if i in g)

    if lyrics_source == "manual_estimated_timing":
        lines = _manual_lines(song["lyrics_manual"])
        vocal = [s for s in sections if s["label"] not in ("intro", "outro", "instrumental")] or sections
        total = sum(s["end"] - s["start"] for s in vocal)
        per = total / max(len(lines), 1)
        cursor_i, acc = 0, 0.0
        segs = []
        for ln in lines:
            s = vocal[min(cursor_i, len(vocal) - 1)]
            st = s["start"] + acc
            segs.append({"start": round(st, 3), "end": round(min(st + per, s["end"]), 3), "text": ln, "estimated": True})
            acc += per
            while cursor_i < len(vocal) and s["start"] + acc >= s["end"]:
                acc -= (s["end"] - s["start"])
                cursor_i += 1
                if cursor_i < len(vocal):
                    s = vocal[cursor_i]

    key, mode, _ = _key(chroma)
    prev = 0.0
    for s in sections:
        e = s["energy_norm"]
        if e > 0.85:
            mood = "triumphant" if mode == "major" else "defiant"
        elif e - prev > 0.15:
            mood = "rising"
        elif e < 0.45:
            mood = "reflective" if mode == "major" else "brooding"
        else:
            mood = "driven"
        s["emotion"] = mood
        prev = e
        s.pop("chroma", None)
        s.pop("_g", None)
        s["energy_norm"] = round(s["energy_norm"], 3)

    text_lines = [sg["text"].lower() for sg in segs]
    hooks = sorted({t for t in text_lines if text_lines.count(t) >= 2})

    env_t = np.linspace(0, duration, num=min(400, max(2, int(duration * 2))))
    env_v = np.interp(env_t, times, rms / (rms.max() + 1e-9))
    result = {
        "song_id": song_id,
        "duration": round(duration, 3),
        "bpm": round(tempo, 2),
        "key": f"{key} {mode}",
        "beats": [round(float(b), 3) for b in beats],
        "downbeats": [round(float(b), 3) for b in downbeats],
        "bass_hits": bass_hits,
        "sections": sections,
        "sections_note": "Section labels and emotions are estimates from repetition, energy and vocal-band analysis.",
        "lyrics": {"source": lyrics_source, "segments": segs, "whisper": {k: v for k, v in lyr.items() if k != "segments"}},
        "hooks": hooks,
        "energy_curve": [[round(float(a), 2), round(float(b), 3)] for a, b in zip(env_t, env_v)],
    }
    out = config.DATA_DIR / "analysis" / f"song_{song_id}.json"
    out.write_text(json.dumps(result, indent=1))
    db.ex("UPDATE songs SET analysis_path=?, duration=? WHERE id=?", (str(out.relative_to(config.DATA_DIR)), duration, song_id))
    return result


def load(song: dict) -> dict:
    return json.loads((config.DATA_DIR / song["analysis_path"]).read_text())
