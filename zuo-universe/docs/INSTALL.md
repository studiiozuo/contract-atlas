# Installing the theme

## Requirements

- WordPress **6.5+** (uses `wp_enqueue_script_module`); tested on WordPress 7.2.
- PHP **8.1+**; tested on PHP 8.3.
- No plugins are required. Optional extras: Elementor (adds a "Zuo Universe" widget), and any SEO plugin
  (Yoast, Rank Math or AIOSEO). If one is active, the theme stops printing its own meta and OG tags but
  keeps its JSON-LD.
- Permalinks other than "Plain" (Settings → Permalinks → "Post name" is recommended).

## Option A: upload the ZIP

1. Build it with `scripts/package-theme.sh`, or use `dist-zip/zuo-universe-1.0.0.zip`.
2. WordPress admin → Appearance → Themes → Add New → Upload Theme → choose the ZIP → Activate.
3. On activation the theme imports `data/seed.json` once: ventures, agents, skills, series placeholders,
   merch and timeline entries. You can re-run it from **Zuo Universe → Overview → Import starter content**.
   The import is idempotent and never overwrites a post you have edited.
4. Settings → Permalinks → Save once. This flushes the environment URLs; the theme also does it
   automatically when its version changes.
5. Zuo Universe → Settings → **Inquiries, privacy & services** → "Notification recipients": add the e-mail address(es) that should receive inquiry
   notifications. Until you do, inquiries are stored in admin only and no e-mail is sent.

## Option B: from the repository (developers)

```bash
cd frontend && npm ci && npm run build   # writes theme/zuo-universe/assets/dist
ln -s "$PWD/../theme/zuo-universe" /path/to/wp-content/themes/zuo-universe
```

Live-reload development: run `npm run dev` and add
`define( 'ZUO_VITE_DEV', 'http://localhost:5173' );` to `wp-config.php`.

## Local sandbox

`scripts/dev-wp.sh setup` builds a self-contained WordPress (SQLite, no MySQL) in `.wp/`, activates the
theme and imports the seed. `scripts/dev-wp.sh serve` serves it on http://127.0.0.1:8089. Outgoing HTTP
and automatic updates are disabled in this sandbox.

## Python utilities (optional)

```bash
cd services
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m pytest
.venv/bin/python -m zuo_services validate ../theme/zuo-universe/data/seed.json
```

See [DEPLOYMENT.md](DEPLOYMENT.md#optional-python-service) to run the API.

## Uninstalling

Switching theme leaves your content in place. The custom post types are registered by the theme, so the
posts are hidden while another theme is active and reappear when you switch back. Inquiries follow the
retention period set in Settings and can be exported or erased with WordPress's personal-data tools
(Tools → Export/Erase Personal Data).
