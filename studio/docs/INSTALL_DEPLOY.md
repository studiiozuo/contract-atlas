# Install and deploy

## 1. Local development

```bash
cd studio
python3 -m pip install -r requirements.txt     # Python 3.12+; ffmpeg on PATH for post-production
uvicorn app.main:app --reload                  # http://localhost:8000/admin
python3 -m pytest -q tests
```

Without `SUPABASE_URL`, data lives in `data/studio.sqlite3` and files in `data/media/` (both git-ignored). Without `FOUNDER_PASSWORD` in development, you are signed in as founder automatically. Production refuses to start without a password.

## 2. Database (Supabase)

1. Prefer a **dedicated Supabase project** for the studio. Using an existing project also works: every object is prefixed `studio_`.
2. Apply the migration with **SQL Editor → paste `supabase/migrations/0001_studio.sql` → Run**, or `supabase db push`.
3. The migration creates the private `studio-assets` bucket. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (Settings → API). Keep the service key server-side only.

## 3. Deploy the API

The app is one container (`Dockerfile`: Python + FFmpeg + fonts, non-root user).

```bash
docker build -t studio .
docker run --env-file .env -p 8000:8000 studio
```

It runs on any container host (Render, Fly.io, Railway, Cloud Run and similar). Requirements:

- HTTPS, with `PUBLIC_BASE_URL` set to the https URL.
- `STUDIO_ENV=production`. Startup fails if the password, `AUTH_SECRET`, `CRON_SECRET`, Supabase or https are missing.
- A single instance: the rate limiter is in-memory. Files go to Supabase Storage, so local disk can be ephemeral.
- Health check: `GET /healthz`.

**Daily workflow:** schedule `POST /api/cron/daily` with `Authorization: Bearer $CRON_SECRET` (see `deploy/cron.example`). It does nothing until enabled in Settings with at least one location.

## 4. WordPress + WooCommerce + Stripe

1. Use a WordPress site that can install plugins. On WordPress.com that means a plan with plugin support.
2. Install **WooCommerce** and **WooCommerce Stripe Payment Gateway**, then connect your Stripe account inside WooCommerce.
3. Upload `wordpress/studio-connector/` (zip the folder) under **Plugins → Add New → Upload** and activate it. Then go to **Settings → Studio Connector**:
   - Command Center URL = `PUBLIC_BASE_URL`.
   - Plugin key = `WP_PLUGIN_SECRET`. Better: put `define('STUDIO_PLUGIN_KEY','…');` in `wp-config.php`.
4. **WooCommerce → Settings → Advanced → REST API → Add key** (Read/Write) → set `WC_CONSUMER_KEY` and `WC_CONSUMER_SECRET`, and `WP_BASE_URL`.
5. **WooCommerce → Settings → Advanced → Webhooks → Add webhook**:
   - Topic **Order updated**.
   - Delivery URL `https://<api>/webhooks/woocommerce`.
   - Secret = `WC_WEBHOOK_SECRET`.
   - API version WP REST API v3.
   - Optionally add a second webhook for **Order created**.
6. In the Command Center, run **Catalog → Sync to WooCommerce**. It creates or updates the virtual products by SKU (`studio-package-*`, `studio-upgrade-*`) and stores their ids, so the site's buttons link to checkout. `woocommerce/products.json` shows the exact payloads. Regenerate it with `python3 scripts/export_woo_products.py`.
7. Create the pages from `wordpress/pages/`. Paste each file into the block editor's Code view; slugs are in each file's first line. Have the **legal drafts reviewed** before publishing: `terms.html`, `privacy.html` and `revision-refund-policy.html`. Regenerate the industry pages with `python3 wordpress/build_industry_pages.py`.
8. Monthly package: without the paid **WooCommerce Subscriptions** extension it is sold one month at a time. Buying that extension is a spend decision for you.

## 5. Gmail (sending approved outreach)

1. In Google Cloud Console, create a project, enable the **Gmail API**, configure the OAuth consent screen and create an **OAuth client (Web)**.
2. Get a refresh token with scope `https://www.googleapis.com/auth/gmail.send` (for example with the OAuth 2.0 Playground and your own client id/secret).
3. Set `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` and `GMAIL_SENDER`.
4. Set `STUDIO_POSTAL_ADDRESS`. Outreach cannot be sent without it.

Until Gmail is configured, approved emails can be copied and sent by hand. Mark them sent in the dashboard so caps and follow-up rules still apply.

## 6. Other keys (optional)

- **`ANTHROPIC_API_KEY`**: research, concepts, scripts, storyboards, replies. Industry playbooks and templates are used without it.
- **`GOOGLE_PLACES_API_KEY`**: enable "Places API (New)" in Google Cloud. Set your per-request cost in Settings.
- **`ELEVENLABS_API_KEY`**: voiceover generation. Otherwise upload a licensed VO file.

## 7. Verify

- `GET /healthz` → `{"ok": true}`.
- **Integrations** page shows each service. The free connection tests do not spend money.
- Submit the concept form on the site → an inquiry appears under **Sales**.
- Place a WooCommerce test-mode order → the order is verified, a project is created and a production-budget approval appears.
