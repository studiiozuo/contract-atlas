# 10 · Organic Marketing

Creates organic content with tracked links for approval.

## Responsibilities
- TikTok / Shorts scripts
- Pinterest pins
- SEO blog articles
- Captions
- Email to consenting customers

## Task kinds
- `marketing.generate` — Generate content
- `marketing.daily` — Daily content run (scheduled)

## Operation
- Shift: Afternoon operations; default schedule `0 16 * * *` (UTC, editable in Agent Control Center → Configure).
- Default daily AI budget: $2. When exhausted, paid AI calls stop and deterministic engines are used where possible.
- AI usage: optional. Every paid call is recorded in `expenses` and charged to this agent.
- Controls: Start, Pause, Resume, Stop, Retry, Configure, View Activity, Assign Task.
- Guardrails: original work only; never invents data, IDs, URLs or successful connections; publishing and paid actions need explicit operator authorisation.
