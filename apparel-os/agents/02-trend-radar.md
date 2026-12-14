# 02 · Trend Radar

Finds and ranks commercially promising apparel trends with sources.

## Responsibilities
- Seasonal retail calendar
- Etsy marketplace competition (API)
- Web research (Claude web search)
- Rank by demand, competition, seasonality, profit, organic potential, IP risk

## Task kinds
- `trend.scan` — Scan trends (scheduled)

## Operation
- Shift: Morning operations; default schedule `0 13 * * *` (UTC, editable in Agent Control Center → Configure).
- Default daily AI budget: $1. When exhausted, paid AI calls stop and deterministic engines are used where possible.
- AI usage: optional. Every paid call is recorded in `expenses` and charged to this agent.
- Controls: Start, Pause, Resume, Stop, Retry, Configure, View Activity, Assign Task.
- Guardrails: original work only; never invents data, IDs, URLs or successful connections; publishing and paid actions need explicit operator authorisation.
