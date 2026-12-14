# 11 · Sales Intelligence

Analyzes real commerce data and recommends where to invest.

## Responsibilities
- Daily metrics
- Bestsellers by design/collection/colour
- Contribution profit
- Recommendations

## Task kinds
- `sales.analyze` — Analyze sales (scheduled)

## Operation
- Shift: Evening operations; default schedule `30 2 * * *` (UTC, editable in Agent Control Center → Configure).
- Default daily AI budget: $1. When exhausted, paid AI calls stop and deterministic engines are used where possible.
- AI usage: optional. Every paid call is recorded in `expenses` and charged to this agent.
- Controls: Start, Pause, Resume, Stop, Retry, Configure, View Activity, Assign Task.
- Guardrails: original work only; never invents data, IDs, URLs or successful connections; publishing and paid actions need explicit operator authorisation.
