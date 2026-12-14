# 01 · Chief Operating Officer

Runs the daily operating cycle, budgets and executive report.

## Responsibilities
- Assign agent tasks
- Track progress to 100 daily orders
- Enforce budgets
- Identify bottlenecks
- Pause failing workflows
- Daily executive report

## Task kinds
- `coo.daily_cycle` — Daily operating cycle (scheduled)
- `coo.report` — Executive report

## Operation
- Shift: Morning operations; default schedule `15 13 * * *` (UTC, editable in Agent Control Center → Configure).
- Default daily AI budget: $1. When exhausted, paid AI calls stop and deterministic engines are used where possible.
- AI usage: optional. Every paid call is recorded in `expenses` and charged to this agent.
- Controls: Start, Pause, Resume, Stop, Retry, Configure, View Activity, Assign Task.
- Guardrails: original work only; never invents data, IDs, URLs or successful connections; publishing and paid actions need explicit operator authorisation.
