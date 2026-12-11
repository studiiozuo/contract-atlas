# CLAUDE.md — working on PixelSpun

Self-contained app in `pixelspun/`, separate from the Contract Atlas app at the repo root. Don't mix the two.

## Ground rules (product invariants — tests enforce most of them)
- Never fabricate: no fake views, metrics, revenue, transcripts, quotes or "connected" integrations. Missing capability → `blocked` with a reason, or UNSUPPORTED plus manual mode.
- Revenue = rows in `payouts` only. Estimates, submissions and approvals live in `reward_transactions` and are labelled as not cash.
- Publishing requires a valid HMAC-signed `clip_publication` approval whose payload hash matches the **current** render sha256 and caption (`verifyApproval`).
- Paid spend goes through `assertCanSpend` (default limit $0, `paid_services_authorized=false`); record every cost with `recordExpense`.
- External text is untrusted: fence it with `fenceUntrusted`, run `detectInjection` on terms, and never let it change settings or permissions.
- Every tenant query takes `orgId`. Postgres RLS mirrors this.

## Layout
- `src/lib/db/`: `schema.ts` (registry, must match SQL; `tests/db` checks parity), `store.ts` (local JSON or Postgres driver), `types.ts`
- `src/lib/orchestrator/`: `queue.ts` (durable queue), `handlers.ts` (one handler per task type)
- `src/lib/engine/`: pure logic (terms, compliance, finance, viral, quality, approvals, progression), unit tested
- `src/lib/pipeline.ts`: user-initiated workflow actions used by API routes
- `src/app/api/**`: thin route handlers wrapped in `route(minRole, fn)` (auth, role, CSRF origin check, error mapping)
- `src/app/(app)/**`: server pages plus client components in `src/components/<area>`
- `video-service/`: FastAPI + FFmpeg (`CONTRACT.md` is the interface)
- `supabase/migrations/`: SQL schema and RLS. Keep `schema.ts` in sync.

## Next.js 16 notes
`params` is a Promise (`await param(ctx)`). Use `src/proxy.ts` (not middleware). Use `app/manifest.ts` for the PWA. Read `node_modules/next/dist/docs/` before using unfamiliar APIs.

## Before committing
`npm run typecheck && npm run lint && npm test && npm run test:db && npm run build` (and `npm run test:e2e` for UI changes).
