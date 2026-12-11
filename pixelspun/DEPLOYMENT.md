# Deployment

Nothing in this repo provisions paid infrastructure. Every option below is something **you** choose and authorize.

## Option A: single host with Docker Compose (simplest; self-hosted)

```bash
cp .env.example .env    # fill AUTH_SECRET, CREDENTIALS_ENCRYPTION_KEY, CRON_SECRET, DATABASE_URL, VIDEO_SERVICE_TOKEN
docker compose up -d --build                 # web :3100, worker, video (internal)
docker compose --profile db up -d db         # optional local Postgres (auto-applies migrations on first start)
```

- The web, worker and video services share the `media` volume (`MEDIA_ROOT=/media`).
- Put a TLS reverse proxy (Caddy or nginx) in front of `web:3100`. Install the PWA from Safari ("Add to Home Screen").
- Enable local transcription with `WITH_WHISPER=1 docker compose build video`. Model weights download on first use (from Hugging Face), or set `WHISPER_MODEL_DIR` to pre-downloaded weights.

## Option B: Supabase (database + auth) with the app on your host

1. Create a Supabase project (or use an existing one you choose).
2. Apply the migrations in order: `supabase/migrations/0001_schema.sql` then `0002_rls.sql`.
   - Use the Supabase SQL editor, `psql "$DATABASE_URL" -f …`, or `supabase db push`.
   - Both files are idempotent (tested by applying them twice).
3. Set `DATABASE_URL` to the pooled connection string (Session mode). Keep `DATABASE_SSL` unset (TLS on).
4. Optional: set `SUPABASE_URL` + `SUPABASE_ANON_KEY` to use Supabase Auth for sign-up and sign-in. The anon key is used **server-side only**.

> During this build the coding session could see one existing Supabase project (apparently the Contract Atlas app's). Migrations were **not** applied there. That needs your explicit go-ahead.

## Option C: Vercel (web) + separate video host

- **Vercel:** deploy `pixelspun/` as the project root. Set the env vars and add a cron to `POST /api/cron/tick` with `Authorization: Bearer $CRON_SECRET`. Use as frequent a schedule as your plan allows; the in-app **Run cycle** button and an external worker also work.
- **Video service:** run it on a VM or container host with FFmpeg. It needs a filesystem shared with the web app for `MEDIA_ROOT`. On serverless, that means replacing local storage with object storage (Supabase Storage/S3). That swap is **not implemented yet** (see PROGRESS.md). So today, Option A (or a single VM running both) is the supported production shape.

## Health
- `GET /api/health`: database and video-service reachability (no auth, no secrets).
- `GET video:8000/health`: FFmpeg, whisper, OpenCV and face-detection availability.

## Backups
Back up Postgres (Supabase PITR or `pg_dump`) and the media volume. The ledger tables are append-only, so restore never needs to reconcile in-place edits.
