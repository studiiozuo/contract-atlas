# 09 · Tapstitch Fulfillment

Supplier mapping, order sync and fulfillment monitoring.

## Responsibilities
- Garment catalog
- Assisted Tapstitch setup queue
- Order sync from storefronts
- Tracking & exceptions
- Duplicate-order prevention

## Task kinds
- `orders.sync` — Sync orders (scheduled)

## Operation
- Shift: All-day operations; default schedule `0 * * * *` (UTC, editable in Agent Control Center → Configure).
- Default daily AI budget: $0. When exhausted, paid AI calls stop and deterministic engines are used where possible.
- AI usage: none. Every paid call is recorded in `expenses` and charged to this agent.
- Controls: Start, Pause, Resume, Stop, Retry, Configure, View Activity, Assign Task.
- Guardrails: original work only; never invents data, IDs, URLs or successful connections; publishing and paid actions need explicit operator authorisation.
