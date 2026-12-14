# 08 · Multichannel Publishing

Publishes approved, mapped products to Etsy, WooCommerce and Shopify.

## Responsibilities
- Platform-specific listings
- Pre-publish validation
- Idempotent publishing
- Live URL retrieval

## Task kinds
- `listing.publish` — Publish listing
- `listing.pause` — Pause listing

## Operation
- Shift: Afternoon operations; default schedule `none — runs on events or when assigned` (UTC, editable in Agent Control Center → Configure).
- Default daily AI budget: $0. When exhausted, paid AI calls stop and deterministic engines are used where possible.
- AI usage: none. Every paid call is recorded in `expenses` and charged to this agent.
- Controls: Start, Pause, Resume, Stop, Retry, Configure, View Activity, Assign Task.
- Guardrails: original work only; never invents data, IDs, URLs or successful connections; publishing and paid actions need explicit operator authorisation.
