# CLAUDE.md — PixelSpun Music Video Command Center

Instructions for Claude Code working in `pixelspun/`. (The repo root is an unrelated Next.js app; its AGENTS.md does not apply here.)

## Layout
- `backend/pixelspun/` — FastAPI app (`api.py`), state machine + task queue (`pipeline.py`), agents (`agents/`), provider adapters + zero-cost router (`providers/`), publishers (`publishers/`), album factory (`album.py`).
- `backend/migrations/*.sql` — applied in order by `db.migrate()`; never edit a released migration, add `002_*.sql`.
- `wordpress-plugin/pixelspun-command-center/` — PHP proxy + standalone app template; `assets/app.js` is vanilla JS (no build).
- `scripts/` — install, plugin packaging, REG A draft seed, synthetic test-signal generator.

## Hard rules
- **$0 generation spend.** Never add a provider path that can bill without the gate in `providers/registry.py::zero_cost_gate`. Treat HTTP 402 as refusal (except Pollinations `FREE_LIMIT`, which is a rate limit). Never buy credits, never create accounts, never rotate IPs or keys to dodge free-tier limits.
- **No fabricated progress or quality.** Dashboard values must come from DB rows written by real work. QC scores only measured checks; subjective items go to `requires_human_review`.
- **Label fallbacks.** Procedural plates are `native_ai=0` and must stay visibly labelled; the whole video is "AI stills + motion graphics", not native AI video.
- **Never replace the user's song or lyrics** with generated music/lyrics. Projects without audio stay `awaiting_audio`.
- **Original characters only**; no real-person likeness without the upload authorization checkbox.
- **Publishing requires approval** (`distribution.check_approval`). Do not publish anything publicly on the user's behalf from a Claude session without explicit confirmation.
- Secrets: API token lives in WordPress options or the `PIXELSPUN_API_TOKEN` constant and in the worker env; OAuth credentials are Fernet-encrypted in `connected_accounts`. Nothing secret goes to `app.js`.

## Working with the MCP stack
- WordPress.com MCP: deploy the plugin (`wpcom-plugin-upload`), create the private Command Center page. pixelspun.com is the Atomic site (blog_id 259446792).
- Higgsfield / vidIQ MCP: read balances only, then record observations with `POST /api/providers/{id}/status`. Do not generate with them unless the user explicitly approves spending their plan credits.
- Treatments: you can write a richer creative treatment and `PUT /api/projects/{id}/treatment` (fields: concept, acts, characters, locations, ...) before the storyboard runs.

## Test
```bash
cd backend && python -m pytest -q tests      # offline, renders a real 21 s video end-to-end
```
UI check: run WordPress + plugin locally (see docs/DEPLOYMENT.md "Local WordPress") and screenshot at iPhone 14 Pro size.
