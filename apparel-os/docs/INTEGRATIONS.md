# Integrations and known limitations

Status legend: **Automated** = the app calls an official, documented API with your credentials. **Assisted** = no verified public API is available, so the app prepares everything and a human completes a clearly labelled step. **Operator MCP** = available to you inside Claude Code, never to the deployed app.

| Integration | Mode | What the app does | Limitations |
|---|---|---|---|
| Claude API | Automated (optional) | Concepts, listing/marketing copy, proofreading, trend research with web search (only URLs the search tool returns are kept), CX drafts. Structured outputs, budgets, refusal fallbacks. | Without a key, rule engines are used. Cost estimates use family-level prices (override `AI_PRICE_IN/OUT`); reconcile with the Console invoice. |
| Shopify | Automated | Admin GraphQL: `productSet` with size×colour variants, media, publish to the Online Store publication, status changes, order sync, HMAC-verified `orders/create` webhook. | Needs a custom-app Admin token with the listed scopes. The live URL comes from the product's `onlineStoreUrl`; if the store has no online store channel, no live URL is shown. |
| WooCommerce | Automated | REST v3: variable products + variations, images by URL, publish/draft, order sync, HMAC-verified webhooks. | Site must be HTTPS. Images are fetched by WordPress from signed asset URLs, so `APP_URL` must be publicly reachable. |
| Etsy | Automated, OAuth 2.0 PKCE | Draft listings, image upload, inventory (sizes × colours), production-partner declaration, activation, receipt sync. | Etsy app approval is required. Activation charges Etsy's listing fee — blocked unless *Allow Etsy listing fees* is on. Etsy limits are enforced (140-char title, 13 tags of ≤20 chars). Taxonomy, shipping profile, readiness state and production partner IDs must come from your shop. |
| Tapstitch | **Assisted** | Garment catalog (you enter real product IDs, print areas, costs and mark them verified), print-file download, setup checklist per product, mapping verification gate before publishing, order-exception detection for unmapped SKUs. | No public Tapstitch API was verified, so the app never claims to create Tapstitch products or route orders. Orders reach Tapstitch through Tapstitch's own store integrations; the app reads status and tracking from the stores. |
| Higgsfield | **Operator MCP + assisted import** | In a Claude Code session the Higgsfield MCP can generate lifestyle images, videos and graphics. Bring results in with *Import artwork* (new design version → QC → approval) or *Import lifestyle media* (product images / video). | The deployed app does not call Higgsfield. Generations spend your Higgsfield credits and need your confirmation. Only import assets you have rights to. |
| WordPress MCP | Operator MCP | Useful for blog/SEO content and site management from Claude Code. WooCommerce publishing itself uses the REST API above. | Not called by the deployed app. |
| Playwright MCP | Operator MCP / dev | Browser verification of the app. | Never used to bypass logins, CAPTCHAs or platform controls. |
| GitHub MCP | Operator MCP / dev | Repository work. | — |
| Supabase | Automated (optional) | Postgres document store with RLS, private storage bucket, signed asset delivery. | Without it, data lives in `.data/` (single instance; not for serverless production). |
| Imaging service | Automated (optional) | FastAPI + Pillow normalisation of imported art (sRGB, exact canvas, 300 DPI, never upscaled). | Without it, imports must already be 8-bit RGBA PNG. |
| Scheduler | Automated | Vercel Cron or `npm run worker` → `/api/cron/tick` (Bearer `CRON_SECRET`). | Vercel Hobby crons run at most daily; use Pro or the worker for hourly order sync. |

## Session notes (this build)

- MCP servers inspected during development: Higgsfield, WordPress, Playwright, Gmail, GoDaddy, Wix and others connected; **GitHub, Supabase and Context7 MCP servers failed to connect** (proxy tunnel refused), so the Supabase migration has not been applied to any project and repository operations used git directly.
- No external store, Etsy app or Tapstitch account was connected, so publishing and order sync were verified against the code paths and official documentation only — not against live stores.
- No paid generation (Claude, Higgsfield) was run while building; tests run with AI disabled.
