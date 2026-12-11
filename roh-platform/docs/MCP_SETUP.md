# MCP & API Setup

How to connect Claude Code (or another MCP client) to the ROH WordPress site,
Higgsfield and YouTube. Nothing in this document has been executed against a
real ROH site yet: **no ROH site exists**. Version numbers are deliberately
not pinned — **verify at install time**.

## 0. Hard rule — never touch unrelated sites

The WordPress.com account connected in the build session has **7 existing
sites, none of which are ROH**. They are unrelated production sites:

**Existing unrelated sites (do not modify):** PixelSpun, Fitment Foundry,
R.O.G.U.E., Free Tha Solid, Tee Escapes, Gang Sheets Builder, National Bag
Grabbers.

Rules:

- Never call any write tool (`wpcom-plugin-install`, `wpcom-plugin-upload`,
  `wpcom-theme-upload`, `wpcom-mcp-pages-create`, `wpcom-switch-theme`,
  `wpcom-site-settings-update`, `execute_remote_ability`, …) with a
  `wpcom_site` that is one of the sites above.
- Before every site-specific call, resolve the target with
  `wpcom-user-sites`, confirm the site's name/URL is the ROH site, and
  record its numeric ID in `CLAUDE.md` / the task log. Use the ID, not a
  guessed slug.
- If the ROH site cannot be positively identified, stop and ask the owner.
- Read-only calls against unrelated sites are also unnecessary — don't make them.

## 1. Option A — self-hosted WordPress via the official MCP Adapter

Recommended for staging on your own host (see [`DEPLOYMENT.md`](DEPLOYMENT.md)).

Requirements (verify at install time):

- WordPress with the **Abilities API** — in core from WordPress 6.9. On older
  versions the engine skips ability registration (it guards with
  `function_exists( 'wp_register_ability' )`). The build session's local
  staging ran WordPress 6.7-alpha, so **abilities were not exercised**.
  Current WordPress per packagist `johnpbloch/wordpress-core` was 7.2.0 at the
  time of writing.
- The **MCP Adapter** plugin, slug `mcp-adapter`, from the
  `WordPress/mcp-adapter` GitHub repository (version: verify at install time;
  follow that repository's README for the current transport — HTTP endpoint
  and/or STDIO via WP-CLI).

Steps:

1. On the ROH staging site, install and activate `mcp-adapter` (upload the
   release zip in **Plugins → Add New → Upload**, or Composer if your host
   uses it). It could not be downloaded in the build session (network policy
   blocked GitHub zipballs).
2. Activate `roh-expedition-engine`. On WP ≥ 6.9 it registers the abilities in
   [`integrations/wordpress/abilities.md`](../integrations/wordpress/abilities.md)
   (read-only first).
3. Create a dedicated WordPress user, e.g. `roh-mcp`, with role `roh_owner`
   **only if** it must approve; otherwise a role with `roh_view_dashboard`
   and `roh_manage_agents` only.
4. Create an **application password** for that user:
   **Users → Profile → Application Passwords → Add New**, name it
   `claude-code-mcp`. Copy it once; store it in `.env` as
   `ROH_WP_APP_PASSWORD` (never commit). HTTPS is required for application
   passwords on non-local sites.
5. Add the server to Claude Code, using the endpoint/transport the adapter's
   README documents (verify at install time), e.g. an HTTP MCP server at your
   site's adapter endpoint with Basic auth `roh-mcp:<application password>`.
6. Test with a read ability (`roh/get-expeditions`). Confirm demo data is
   labelled.

## 2. Option B — WordPress.com

WooCommerce and custom plugins on WordPress.com require a **paid plan that
allows plugins** (Business/Commerce tier or the current equivalent — verify
at purchase time). **The owner must approve the spend before anything is
purchased.** Claude must not buy plans or domains.

1. Owner creates a **new** site for ROH (or a staging site of a new ROH
   site). Do **not** repurpose any existing site listed in §0.
   - MCP tools exist for this (`wpcom-mcp-create-site`,
     `wpcom-staging-site-create`), but they are only to be used after the
     owner has explicitly approved creating the site and its plan cost.
2. Record the new site's ID; verify it with `wpcom-user-sites`.
3. Install WooCommerce and WooCommerce Stripe Gateway on the ROH site
   (`wpcom-plugin-install`, ROH site ID only).
4. Upload ROH plugins and theme as zips (`wpcom-plugin-upload`,
   `wpcom-theme-upload`) — ROH site ID only, staging first.
5. Pages: create policy pages from `data/seed/pages/` as **drafts**
   (`wpcom-mcp-pages-create` with status `draft`). Never publish without a
   `website_publication` approval and legal review.
6. Remote abilities registered by the engine can be listed with
   `search_remote_abilities` / `describe_remote_abilities` once the site is
   connected; `execute_remote_ability` for non-read-only abilities requires
   approval.

## 3. Application passwords (any host)

| Variable | Meaning |
|---|---|
| `ROH_WP_URL` | site base URL, e.g. `https://staging.example.com` |
| `ROH_WP_USER` | dedicated service user |
| `ROH_WP_APP_PASSWORD` | application password (spaces allowed) |

Test: `curl -u "$ROH_WP_USER:$ROH_WP_APP_PASSWORD" "$ROH_WP_URL/wp-json/roh/v1/admin/dashboard"`.
Revoke immediately if leaked (Users → Profile → Application Passwords → Revoke).

## 4. Higgsfield

Build-session facts: the Higgsfield MCP server is connected (tools such as
`balance`, `estimate_image_cost`, `estimate_video_cost`, `generate_image`,
`generate_video`, `generate_image_batch`, `jobs_wait`, `media_upload`,
`media_confirm`, `show_generations`). `balance` returned **credits: 0**, plan
"plus". The **Higgsfield CLI is not installed**. Nothing has been generated.

Setup:

1. MCP: already configured in the Claude Code session; for a new machine add
   the Higgsfield MCP server per Higgsfield's documentation (verify at setup
   time) and sign in.
2. CLI (optional): install per Higgsfield's official docs (verify at install
   time). Not required for the workflow.
3. Budget: set `HIGGSFIELD_CREDIT_BUDGET` (credits per approval window) and
   `HIGGSFIELD_MAX_CREDITS_PER_ITEM` in `.env`. The cost guard
   (`integrations/higgsfield/cost-guard.mjs`) uses them to split a plan into
   "fits budget" and "needs approval".
4. Workflow: `balance` → `estimate_*_cost` → cost guard → `creative_spend`
   approval → small test batch → review → register asset. Details in
   [`integrations/higgsfield/README.md`](../integrations/higgsfield/README.md).
5. Generation is **blocked** until the four founding design boards are
   uploaded to `assets/references/` and credits are purchased by the owner.

## 5. YouTube Data API v3

No credentials exist yet.

1. In Google Cloud Console (owner's account) create a project, enable
   **YouTube Data API v3**, create an **API key**, restrict it to that API and
   (for server use) to the server's IP.
2. Put it in `wp-config.php` as `define( 'ROH_YOUTUBE_API_KEY', '…' );` or
   the option `roh_youtube_api_key`; locally in `.env` as `ROH_YOUTUBE_API_KEY`.
3. Without a key, `ROH\Integrations\YouTube\Client` returns clearly-labelled
   fixture placeholders. See
   [`integrations/youtube/README.md`](../integrations/youtube/README.md).

## 6. Other MCP servers in the build session

GoDaddy and Wix MCP servers were present but are **not used** by ROH. GitHub,
Supabase and context7 MCP servers failed to connect; they are not needed.
