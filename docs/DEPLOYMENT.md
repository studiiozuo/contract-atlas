# Deployment guide — PixelSpun Workforce

Frontend + API on **Vercel**, persistent agent worker on **Railway**, data on **Supabase**, queue dispatch on
**Railway Redis**, payments on **Stripe**. Contract Atlas deploys with it unchanged.

## 0. Local (MacBook)

```bash
npm install
cp .env.example .env.local      # nothing required for the demo
npm run dev                     # http://localhost:3000/workforce
```
Click **Load demonstration data**. Everything runs on local JSON files in `.data/` with simulated agent output.
Optional: `npm run pw:worker` in a second terminal processes the queue continuously (the UI also drains it after
each action). Heavy work belongs on the Railway worker, not the laptop.

## 1. Supabase

1. Create a project. In the SQL editor run `supabase/migrations/0001_init.sql` (Contract Atlas) then
   `supabase/migrations/0002_pixelspun.sql`.
2. Copy `SUPABASE_URL` and the **service-role** key (`SUPABASE_SERVICE_ROLE_KEY`) — server-only, never `NEXT_PUBLIC_`.
3. Realtime is enabled for `pw_agent_events`, `pw_approvals`, `pw_notifications`, `pw_tasks`, `pw_projects`.
   For members reading directly with Supabase Auth, insert a `pw_users` row with `auth_user_id`.

## 2. Vercel

1. Import the repo. Set environment variables (Production):
   `APP_PASSWORD`, `AUTH_SECRET` (`openssl rand -hex 32`), `CRON_SECRET`, `PW_ENCRYPTION_KEY` (`openssl rand -hex 32`),
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `XAI_API_KEY`, `XAI_MODEL`, `XAI_PRICE_INPUT_PER_M`,
   `XAI_PRICE_OUTPUT_PER_M` (check current values at docs.x.ai), `REDIS_URL` (Railway Redis public URL),
   `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `APP_URL=https://<your-domain>`.
2. `vercel.json` schedules `/api/workforce/cron` daily (Hobby-plan compatible); the Railway worker is the real-time runner.
3. Point `pixelspun.com` at the project; `/store` is the public storefront.

## 3. Railway (worker + Redis)

1. New project → add **Redis**. Copy its URL into `REDIS_URL` on both Railway and Vercel.
2. Add a service from this repo. `railway.json` runs `npm run pw:worker` with restart-always.
3. Set the same server env vars as Vercel (Supabase, xAI, `PW_ENCRYPTION_KEY`, `REDIS_URL`), plus optionally
   `WORKER_ENVS=live` and `WORKER_BATCH=10`.

## 4. Stripe

1. Dashboard → Developers → Webhooks → endpoint `https://<domain>/api/stripe/webhook`, event
   `checkout.session.completed`. Put the signing secret in `STRIPE_WEBHOOK_SECRET`.
2. Test with test-mode keys and `stripe trigger checkout.session.completed` (or a test checkout). Payments become
   "collected" only through this verified webhook.

## 5. Go live

1. Sign in, open **Integrations** and **Test** xAI (and Stripe).
2. **System Settings → Enable live workforce**: every readiness check must pass (xAI tested, durable DB, password gate,
   encryption key, spend cap, Supervised mode), then **Request operator approval**, approve it, then
   **ENABLE LIVE WORKFORCE**. Live starts in Supervised mode with the $5/day API cap.
3. Add your **real** qualifications and portfolio in Settings — proposals use only these and mark gaps `[NEEDS INPUT]`.
4. Fiverr/Upwork run in manual-import + approval mode: paste listings into Opportunity Radar, approve drafts,
   submit them yourself on the marketplace and mark them Submitted.

## Operations

- **Emergency stop** in the top bar pauses everything; department/agent pause in Agent Workforce.
- Dead-lettered jobs appear in Production Pipeline; fix the cause and re-run the queue.
- Back up Supabase regularly; ledgers (`pw_agent_experience_transactions`, `pw_audit_logs`,
  `pw_revenue_transactions`) are append-only by trigger.

## Checks before every deploy

```bash
npm run typecheck && npm test && npm run build && npm run test:e2e
```
