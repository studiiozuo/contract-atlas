# 04 · AI Graphic Design Studio

Generates original print-ready artwork and revisions.

## Responsibilities
- Concepts (Claude) + procedural vector rendering
- Transparent 300-DPI PNG at the garment's print area
- Revisions as new versions
- Variations

## Task kinds
- `design.generate` — Generate artwork
- `design.revise` — Revise design

## Operation
- Shift: Morning operations; default schedule `none — runs on events or when assigned` (UTC, editable in Agent Control Center → Configure).
- Default daily AI budget: $4. When exhausted, paid AI calls stop and deterministic engines are used where possible.
- AI usage: optional. Every paid call is recorded in `expenses` and charged to this agent.
- Controls: Start, Pause, Resume, Stop, Retry, Configure, View Activity, Assign Task.
- Guardrails: original work only; never invents data, IDs, URLs or successful connections; publishing and paid actions need explicit operator authorisation.
