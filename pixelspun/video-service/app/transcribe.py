"""Optional transcription via faster-whisper. Never fabricates text."""

from __future__ import annotations

import importlib.util
import os
import threading
from typing import Any, Optional

ALLOWED_MODELS = ("tiny", "base", "small", "medium", "large-v3")

_models: dict[str, Any] = {}
_lock = threading.Lock()


class TranscriptionUnavailable(Exception):
    pass


def faster_whisper_installed() -> bool:
    return importlib.util.find_spec("faster_whisper") is not None


def _load(model: str):
    with _lock:
        if model in _models:
            return _models[model]
        try:
            from faster_whisper import WhisperModel  # type: ignore  # lazy: optional dependency
        except Exception as exc:  # ImportError or broken install
            raise TranscriptionUnavailable(f"faster-whisper is not installed: {exc}") from exc
        try:
            m = WhisperModel(
                model,
                device=os.environ.get("WHISPER_DEVICE", "cpu"),
                compute_type=os.environ.get("WHISPER_COMPUTE_TYPE", "int8"),
                download_root=os.environ.get("WHISPER_MODEL_DIR") or None,
            )
        except Exception as exc:  # e.g. weights cannot be downloaded
            raise TranscriptionUnavailable(f"could not load whisper model '{model}': {exc}") from exc
        _models[model] = m
        return m


def transcribe(path: str, model: str = "base", language: Optional[str] = None) -> dict:
    whisper = _load(model)
    try:
        segments, info = whisper.transcribe(path, language=language or None, word_timestamps=True, vad_filter=False)
        segs = []
        for s in segments:
            words = [
                {"start": round(float(w.start), 3), "end": round(float(w.end), 3), "word": w.word,
                 "probability": round(float(w.probability), 4)}
                for w in (s.words or [])
            ]
            segs.append({"start": round(float(s.start), 3), "end": round(float(s.end), 3),
                         "text": s.text.strip(), "speaker": None, "words": words})
    except TranscriptionUnavailable:
        raise
    except Exception as exc:
        raise RuntimeError(f"transcription failed: {exc}") from exc
    return {
        "engine": "faster-whisper",
        "model": model,
        "language": info.language or (language or ""),
        "duration": round(float(info.duration or 0.0), 3),
        "segments": segs,
    }
