# Security model

## Authentication & roles
- Owner signs in with `APP_PASSWORD`; additional users (editor, viewer) have scrypt-hashed passwords. Sessions are HMAC-signed httpOnly, SameSite=Lax, Secure cookies (`AUTH_SECRET`), 14-day expiry.
- `src/proxy.ts` gates every page and API route; unauthenticated API calls get 401. Login is rate-limited (8 attempts / 10 min per IP).
- RBAC: viewers read; editors approve, revise and publish; only the owner changes settings, budgets, credentials, permissions, garments and users, and only the owner can override an IP flag.
- With `APP_PASSWORD` unset the app runs as a local single operator — do not deploy that way.

## Approval links
- Random 32-byte secrets; only the SHA-256 is stored. Scoped to one design or to the review queue, expiring (`approvalTokenHours`, max 14 days), revocable in Settings, and revoked automatically once the design is approved or rejected. A revision keeps the link valid so the reviewer sees the new version.
- Opening a link only shows the design. Approve/reject require an explicit confirmation step and `confirm: true` server-side; every decision records the actor, channel (session/token), token id and the artwork hash approved.

## Assets
- Artwork and media live in a private bucket (or `.data/assets`). They are served only via `/api/assets/[id]?exp=&sig=` HMAC-signed, expiring URLs, or to a signed-in session.
- Approved versions are locked; the artwork hash is re-checked at approval and a database trigger rejects changes to a locked version's artwork.

## Secrets
- Server-side only: environment variables, or the AES-256-GCM vault (`secrets` table, key from `SECRETS_KEY`/`AUTH_SECRET`). The UI only ever sees "set / not set" and the source. Environment variables override the vault.
- The Supabase service-role key is used only on the server; every table has RLS enabled with no anon policies.

## Commerce safety
- Live publishing, Etsy listing fees, auto-publish and paid ads are separate owner permissions, all off by default; the paid-ads budget defaults to $0 and no agent can launch a paid campaign.
- Webhooks (Shopify, WooCommerce) are verified with HMAC-SHA256 over the raw body using constant-time comparison; deliveries are de-duplicated by delivery ID and only trigger an authenticated pull of orders (the payload itself is not trusted).
- Orders use deterministic IDs per channel + external ID (unique index in Postgres): no duplicate orders. Publishing updates an existing external listing instead of creating a second one. Tasks carry idempotency keys.
- Retries with exponential backoff; lease recovery after crashes; per-agent failure circuit breaker.
- Customer data minimisation: orders store initials + region only; inquiry drafts never include personal details; full customer records stay in the sales channel.
- Never bypasses authentication, CAPTCHA or platform controls; only official APIs and the operator's own credentials are used.

## Audit & backups
- `audit_logs` records approvals, rejections, revisions, restores, publishing, credential changes, settings, users, links and task actions (Activity → Audit log).
- Backups: enable Supabase point-in-time recovery / daily backups; locally, copy `.data/`.

## Headers
`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` (approval/preview links use `no-referrer`), a restrictive `Permissions-Policy`, and HSTS in production.
