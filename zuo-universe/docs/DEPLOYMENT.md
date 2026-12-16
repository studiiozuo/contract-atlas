# Deployment

## WordPress (the site)

The site is a normal WordPress theme. Any host that runs WordPress 6.5+ / PHP 8.1+ works.

1. **Staging first.** Upload the ZIP to a staging copy and run the checks below before production.
2. Build with `scripts/package-theme.sh`. It validates content, regenerates `workflows.json` and the GLB
   models, builds and tests the frontend, lints PHP, then writes `dist-zip/zuo-universe-<version>.zip` and
   its `.sha256`.
3. Upload and activate (see [INSTALL.md](INSTALL.md)). Save permalinks once.
4. Configure **Zuo Universe → Settings** (tabs: Identity & sections · Intro & 3D environment ·
   Production metrics & scores · Inquiries, privacy & services).
5. Point the Playwright suite at staging. It submits **one** clearly labelled test inquiry; delete it after:
   ```bash
   cd frontend && ZUO_BASE_URL=https://staging.example.com npm run e2e
   ZUO_BASE_URL=https://staging.example.com npm run perf
   ```

### WordPress.com

Uploading a custom theme on WordPress.com needs a plan with plugin/theme uploads (Business/Creator or
higher, i.e. an Atomic site). Simple sites cannot run custom themes. Use the site's **staging site**
feature, upload the ZIP there, verify, then sync to production.

### Caching and CDN

- Pages are cacheable. The inquiry form fetches a fresh anti-spam token from `GET /wp-json/zuo/v1/form-token`
  (sent with `Cache-Control: no-store`), so full-page caching does not break the form.
- Exclude `/wp-json/zuo/v1/inquiry` and `/wp-admin/admin-post.php` from caching.
- Hashed bundle files under `assets/dist/assets/` can be cached for a year (immutable).
- Turn on gzip/brotli. The 3D chunk is ~1 MB minified and ~270 KB gzipped, and is only downloaded on pages
  that show a scene.
- `.glb` files should be served as `model/gltf-binary`.

### E-mail

Inquiry notifications use `wp_mail()`. Configure SMTP (your host's mailer or an SMTP plugin) so mail is
delivered reliably. Notifications go only to the recipients set in Settings, and the visitor's address is
used as Reply-To only, never as From.

### Rollback

Keep the previous ZIP. To roll back, re-upload it and choose "Replace current with uploaded". Content lives
in the database and is unaffected.

## Optional Python service

The theme never needs it: every feature has a WordPress/PHP path. Deploy it only if you want anonymous
environment-view analytics or want to use the utilities as an API.

```bash
cd services
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp ../.env.example .env   # fill in, then export the variables (or use your process manager's env file)
.venv/bin/uvicorn zuo_services.api:app --host 127.0.0.1 --port 8090 --proxy-headers
```

Put it behind HTTPS (nginx, Caddy or a PaaS) on its own subdomain, e.g. `api.yangzuo.com`. Then:

1. Set `ZUO_ALLOWED_ORIGINS=https://yangzuo.com`.
2. Set a long random `ZUO_API_TOKEN` (for `/analytics/summary`) and a random `ZUO_HASH_SALT`.
3. In WordPress: Zuo Universe → Settings → **Inquiries, privacy & services** → "Python service URL" =
   `https://api.yangzuo.com`, and turn on "Portfolio analytics".

Endpoints:

| Method | Path | Access |
|---|---|---|
| GET | `/health` | public |
| GET | `/economics?duration=&hours=&cost=&revenue=&episodes=` | public, cached 5 min |
| GET | `/workflows/critical-path` | public |
| POST | `/analytics/event` | public, rate-limited per salted client hash, ≤ 2 KB, hour-precision, no IP stored |
| GET | `/analytics/summary` | `Authorization: Bearer $ZUO_API_TOKEN` |

The in-memory rate limiter is per process. If you run several workers, put a shared limiter in front
(nginx `limit_req`, Cloudflare rules).

## Release checklist

- [ ] `scripts/package-theme.sh` passes
- [ ] `npm run e2e` against staging passes; delete the E2E test inquiry afterwards
- [ ] Inquiry recipients set; a manual test inquiry arrives
- [ ] Founder materials reviewed ([FOUNDER-MATERIALS.md](FOUNDER-MATERIALS.md)): nothing marked "Awaiting
      founder confirmation" that should be public
- [ ] Capability scores reviewed, or hidden (Settings → Metrics)
- [ ] Timeline entries verified (only `verified` entries show dates)
- [ ] [SECURITY.md](SECURITY.md) checklist complete

## Current staging site (WordPress.com)

- Site: `left-jellyfish-collective.wpcomstaging.com`, a private WordPress.com preview site created for this theme. Only the owner (or anyone with the owner's share link) can see it; anonymous visitors get the Coming Soon page.
- Installed with the WordPress.com MCP: `wpcom-theme-upload-request` → upload the ZIP → `wpcom-theme-upload` (sha256-checked, `overwrite: true` for updates) → `wpcom-switch-theme`.
- Preview sites expire 30 days after the last edit unless a plan is added; WordPress.com emails a reminder beforehand.
- Before real use: set inquiry recipients under **Zuo Universe → Settings** and configure outgoing mail; replace the seed content with your own work.
- The e2e suite can target it with `ZUO_BASE_URL`, but only once it is public: the Coming Soon page blocks anonymous test browsers, and the inquiry test submits one real inquiry.
