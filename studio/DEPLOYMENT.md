# Deployment

## Vercel (recommended)
1. Import the repository in Vercel and set **Root Directory = `studio`** (framework: Next.js).
2. Add environment variables from `.env.example` — at minimum `APP_PASSWORD`, `AUTH_SECRET`
   (`openssl rand -hex 32`), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `APP_URL`,
   plus `BRAVE_API_KEY` and/or `ANTHROPIC_API_KEY` for live research.
3. Run the SQL migration in Supabase (see DATABASE.md).
4. Deploy. `vercel.json` registers a daily cron (`17 14 * * *` UTC) on `/api/cron/tick`; Vercel sends
   `Authorization: Bearer $CRON_SECRET`. The tick queues due schedules **only if the operator approved the
   recurring workflow** and drains the task queue.
5. Sign in on your phone and use the browser's "Add to Home Screen" for an app-like icon.

Notes: Hobby plans allow one cron run per day; heavier use benefits from Pro (more frequent cron and
longer function duration — routes that run agents set `maxDuration = 300`). Long work is also processed
after the response with `after()` and by every cron tick.

## Other hosts (VPS, Railway, Render, Docker)
```bash
cd studio && npm ci && npm run build
APP_PASSWORD=… AUTH_SECRET=… SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… CRON_SECRET=… npm start
# in a second process (or system cron with WORKER_ONCE=1):
APP_URL=https://your-host CRON_SECRET=… npm run worker
```
Without Supabase the app stores data in `LOCAL_DATA_DIR` (default `.data/`) — mount a persistent volume.

## Email
To send from the app, verify your sending domain with Resend, set `RESEND_API_KEY`, `APP_URL`, and fill
sender name, sender email and postal address in Settings. Emails include a visible unsubscribe link and
RFC 8058 `List-Unsubscribe` headers; unsubscribes are permanent.

## Security checklist
- [ ] `APP_PASSWORD` strong and unique; `AUTH_SECRET` ≥ 32 random characters
- [ ] Service-role key only in server env vars (never `NEXT_PUBLIC_*`)
- [ ] Migration applied (RLS on, no anon policies)
- [ ] `CRON_SECRET` set
- [ ] Monthly budget and daily paid-call limit reviewed in Settings before approving the recurring workflow
