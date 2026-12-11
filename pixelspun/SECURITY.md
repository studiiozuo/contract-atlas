# Security

## Threat model (summary)
| Threat | Control |
|---|---|
| Cross-tenant access | Every store call takes `orgId`. Postgres RLS on all 34 tables (`is_org_member` / `has_org_role`). Media keys are `org/<orgId>/…`, checked by `assertOrgKey` plus a path-escape check. Tests cover cross-org access in the app (integration) and in SQL (RLS). |
| Session theft / forgery | HMAC-signed, httpOnly, SameSite=Lax cookie (Secure in production). Membership and role are re-checked on every request, so revoked members lose access at once. |
| CSRF | Mutations require a same-origin `Origin` header when present (`checkOrigin`), plus SameSite cookies. |
| Brute force | Per-IP rate limits on login and sign-up. scrypt password hashing with timing equalization for unknown emails. |
| Secrets exposure | No `NEXT_PUBLIC_*` secrets. Integration credentials come from server env and are never entered in the browser. `integration_connections.encrypted_credentials` uses AES-256-GCM (`CREDENTIALS_ENCRYPTION_KEY`), and its column grant is revoked from `authenticated`. `users.password_hash` is also hidden from `authenticated`. `anon` has no grants. |
| Prompt injection | All external text is fenced as `<untrusted_content>`. The shared guardrail prompt forbids following embedded instructions. `detectInjection` flags terms text, which forces compliance **review**. Model output is schema-validated (zod) and can never change settings, permissions or budgets. Those are only changed by authenticated users via role-checked routes. |
| Unauthorized publishing | `clip_publication` approvals are HMAC-signed over the payload hash (render sha256 + caption + hashtags). `registerPublished` verifies the signature against the **current** render, so re-renders and edits invalidate approval. Signatures use `AUTH_SECRET`. |
| Runaway spend | Default `daily_spend_limit_usd = 0` and `paid_services_authorized = false`. `assertCanSpend` runs before every paid call (task ceiling, daily limit, token limit). Raising limits requires the **owner** and creates a signed `budget_authorization` record. Daily render, storage, source-length and concurrency limits. Office milestones never change spending. |
| Ledger tampering | `payouts`, `expenses`, `reward_transactions`, `view_metrics`, `audit_logs` and `agent_events` are append-only (SQL triggers plus store refusal). Corrections are reversal rows. Payout references are unique. |
| Fake metrics / fraud | Metrics are manual entries with `eligible ≤ total` enforced. There are no view-generation or engagement features. Duplicate URLs and duplicate submissions are refused. Per-account daily post limits. Expired campaigns refuse submissions. |
| Copyright | Source upload requires an ACTIVE campaign (qualified and compliant), a rights basis, evidence text and an explicit attestation, all audit-logged. There is no URL downloader for third-party platforms. |
| Media handling | Size-limited streaming upload with sha256. Extension allow-list. Probing rejects non-video files (no retry). FFmpeg runs in a separate, non-root service with a timeout. |
| CSV injection | Exported cells starting with `= + - @` are prefixed with `'`. |
| Headers | `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, restrictive `Permissions-Policy`. |

## Prohibited by design (no code paths exist)
Fake views or engagement, view bots, click farms, unauthorized downloads, CAPTCHA bypass, rate-limit evasion, account farming or creation, mass duplicate posting, deceptive endorsements, misleading edits (captions come verbatim from transcripts), and fraudulent submissions.

## Operational
- Set strong `AUTH_SECRET`, `CREDENTIALS_ENCRYPTION_KEY` and `CRON_SECRET` in production (the app refuses to start auth without `AUTH_SECRET` in production).
- Set `VIDEO_SERVICE_TOKEN` and keep the video service off the public internet (compose `expose`, not `ports`).
- The app connects to Postgres with a server role (bypasses RLS). RLS protects any direct Supabase client access (`authenticated` role).
- Report vulnerabilities privately to the repository owner.
