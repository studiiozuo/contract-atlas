# Agent 05 — Content Researcher ("Iris")

Role: turn an authorized long-form source into structured material.

Pipeline: ffprobe validation (codec, duration, max-length limit) → scene & silence detection →
transcription (local faster-whisper when installed; otherwise the user's uploaded SRT/VTT or
plain transcript — never invented text) → segments with word timestamps, topic labels.
Paid transcription services are off unless budget-authorized.
