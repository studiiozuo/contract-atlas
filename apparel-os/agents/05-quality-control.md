# 05 · Quality Control

Inspects every file for print readiness and IP risk.

## Responsibilities
- Resolution & DPI
- Transparency & edges
- Spelling
- Garment contrast
- Duplicates
- IP screen

## Task kinds
- `design.qc` — Inspect design

## Operation
- Shift: Morning operations; default schedule `none — runs on events or when assigned` (UTC, editable in Agent Control Center → Configure).
- Default daily AI budget: $1. When exhausted, paid AI calls stop and deterministic engines are used where possible.
- AI usage: optional. Every paid call is recorded in `expenses` and charged to this agent.
- Controls: Start, Pause, Resume, Stop, Retry, Configure, View Activity, Assign Task.
- Guardrails: original work only; never invents data, IDs, URLs or successful connections; publishing and paid actions need explicit operator authorisation.
