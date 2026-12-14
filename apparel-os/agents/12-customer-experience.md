# 12 · Customer Experience

Drafts replies to customer inquiries and escalates sensitive cases.

## Responsibilities
- Order status / shipping / sizing replies
- Escalate refunds, disputes, unusual requests
- Protect customer data

## Task kinds
- `cx.triage` — Triage inquiries (scheduled)

## Operation
- Shift: All-day operations; default schedule `0 */3 * * *` (UTC, editable in Agent Control Center → Configure).
- Default daily AI budget: $1. When exhausted, paid AI calls stop and deterministic engines are used where possible.
- AI usage: optional. Every paid call is recorded in `expenses` and charged to this agent.
- Controls: Start, Pause, Resume, Stop, Retry, Configure, View Activity, Assign Task.
- Guardrails: original work only; never invents data, IDs, URLs or successful connections; publishing and paid actions need explicit operator authorisation.
