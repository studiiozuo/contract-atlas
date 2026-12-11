# Progress

_Last updated: 2026-12-11_

## Completed (verified)

| Area | Status | Verified by |
|---|---|---|
| Data model: 34 tables, enums, append-only triggers, constraints, indexes | ✅ | `npm run test:db` (migrations ×2 idempotent, schema↔registry parity) |
| Row-level security, column grants for secrets, anon locked out | ✅ | `tests/db/schema.test.ts` cross-org RLS tests on Postgres 16 |
| Store (local JSON + Postgres drivers) | ✅ | integration tests on both drivers |
| Durable task queue (dependencies, leases, backoff, dead-letter, concurrency, pause, emergency stop, deadlines) | ✅ | integration tests |
| 12 agents, prompts, XP/levels, memory, permissions | ✅ | integration + E2E |
| Campaign import, terms parsing, injection detection, qualification (prediction), compliance, activation gate | ✅ | unit + integration + E2E |
| Video service: probe, analyze, render 1080×1920 with captions + loudnorm, inspect (QA) | ✅ | 36 pytest tests (real FFmpeg) + E2E |
| Transcript upload (SRT/VTT/text); honest `blocked` without whisper | ✅ | integration + E2E |
| Viral moment candidates (verbatim excerpts), clip projects, editor, render, QA | ✅ | integration + E2E |
| Signed approvals (HMAC over render sha256 + caption); stale or edited renders invalidate them | ✅ | unit + integration + E2E |
| Manual distribution packages, publish registration (approval, platform, URL host, duplicates, per-account limits) | ✅ | integration + E2E |
| Metrics, submissions, approvals, payouts, reversals; cash vs estimate separation; CSV export | ✅ | integration + E2E |
| Budget gating ($0 default, owner authorization with signed record), render, storage and token limits | ✅ | integration tests |
| Daily scheduler: freshness sweep, reconcile, growth analysis, daily report | ✅ | `tests/integration/freshness.test.ts` |
| PWA: manifest, icons, service worker (offline shell, push handler), iPhone layout | ✅ | E2E (iPhone 15 emulation, no horizontal overflow) |
| All 11 desktop pages + mobile nav (HQ/RADAR/STUDIO/AGENTS/REVENUE), no console errors | ✅ | E2E (71 checks) |
| PixiJS Virtual Office (7 levels, live statuses, labelled demo mode, celebration) | ✅ | Playwright render tests + E2E |
| Integration Hub with honest statuses and real connection tests | ✅ | E2E |
| Worker, Dockerfiles, docker-compose, `.env.example`, docs | ✅ written | Docker **not built** (no daemon in build env) |

Latest run: typecheck ✅ · lint ✅ · `npm test` 33/33 ✅ · `npm run test:db` 13/13 ✅ · `npm run build` ✅ · `npm run test:e2e` 71/71 ✅ · video-service pytest 36/36 ✅

## Blockers / not verified (honest list)

1. **Local transcription (faster-whisper) is untested.** Model downloads were blocked in the build network. The code path and `WITH_WHISPER=1` image exist; until verified, users upload transcripts.
2. **Docker images were not built.** There's no Docker daemon in the build environment. The Dockerfiles and compose file are written but unbuilt.
3. **Claude API is not exercised.** No `ANTHROPIC_API_KEY`, and the spend default is $0. The adapter (structured outputs, routing, fallback, budget checks) is typechecked and covered for the "not configured / no budget" paths only.
4. **Whop / Content Rewards have no API.** No documented campaign or submission API exists, so they're UNSUPPORTED with manual mode (see MCP_INTEGRATIONS.md).
5. **There is no TikTok / Instagram / YouTube publishing.** It needs approved developer apps + OAuth; publishing is manual.
6. **Migrations aren't applied to Supabase.** Tested against local Postgres 16; applying them to a Supabase project awaits the owner's go-ahead.
7. **Real-time uses polling.** The event log is polled every 5s; Supabase Realtime is not wired.
8. **Storage is local disk only.** Serverless hosting (e.g. Vercel) needs an object-storage adapter; see DEPLOYMENT.md.
9. **Face-tracking crop is untested.** It falls back to a blur background when OpenCV cascades are absent (they were absent here).
10. **Rate limiting is in-process.** Use a shared store with multiple app instances.

## Next tasks

1. Apply migrations to the chosen Supabase project; set `DATABASE_URL`; run `npm run test:db` against a staging DB.
2. Build and smoke-test the Docker images (`docker compose up --build`), including `WITH_WHISPER=1`.
3. Add an `ANTHROPIC_API_KEY` and authorize a small daily budget; verify terms extraction + re-scoring end to end.
4. Add an object-storage adapter (Supabase Storage / S3) behind `src/lib/storage.ts` and the video service.
5. Supabase Realtime subscription for the event log (server-signed channel tokens).
6. YouTube Data API upload (OAuth) as the first automated publishing integration, still gated by signed approval.
7. Web Push subscriptions (VAPID) for approval and payout notifications; the service worker handler already exists.
8. Shared rate-limit store and structured logging/metrics for multi-instance deployments.
