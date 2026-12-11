# MCP & Integration Capability Matrix

Discovery was done in the build environment (December 2026). Rule: **never assume an MCP server or API exists, never invent endpoints or credentials, and never report a connection that wasn't tested.** The in-app Integration Hub (`/integrations`) applies the same rule at runtime:

- **UNSUPPORTED:** no usable API, so the app runs in manual mode.
- **NOT_CONNECTED:** credentials missing.
- **ACTION_REQUIRED:** configured but never tested.
- **CONNECTED / ERROR:** the result of the last real test request.

## 1. MCP servers seen in the build session (developer tooling, not app runtime)

MCP servers are available to the *coding agent* that built this repo, not to the deployed app. None of them are runtime dependencies.

| MCP server | State in build session | Used for | Runtime use in app |
|---|---|---|---|
| context7 | **Failed to connect** (proxy refused tunnel, 403) | — | none |
| github | **Failed to connect** (proxy tunnel) | — (git CLI used instead) | none |
| supabase | **Failed to connect** (proxy tunnel) | — | none; the app talks to Postgres directly via `DATABASE_URL` |
| playwright | Available | UI screenshots and E2E verification | none (E2E uses the Playwright library) |
| filesystem | Available | — | none |
| Higgsfield | Available | **Not used.** Generation spends credits, and no budget authorization was given | none; no runtime Higgsfield API is integrated |
| Gmail, Wix, WordPress, GoDaddy, claude-artifacts | Available | Not relevant / not used | none |

The Supabase **management API** was reachable through the session proxy. It listed one existing project, which appears to belong to the separate Contract Atlas app. **It was not modified.** Applying PixelSpun migrations to any Supabase project is left to the user (see DEPLOYMENT.md).

## 2. Runtime integrations

| Integration | Status | What is real | Manual fallback |
|---|---|---|---|
| **Whop** | **UNSUPPORTED** | — | Whop's public docs describe Content Rewards as a dashboard product. There is **no documented API** for listing campaigns or submitting clips. The Bounties API exists but has no approve/deny for content-reward submissions. `api.whop.com` was also blocked from the build network. Campaigns are imported manually (URL + pasted official terms); submissions happen in the Whop UI and are recorded here. |
| **Content Rewards** | **UNSUPPORTED** | — | Same as above. A third-party claim that Content Rewards moved to contentrewards.com is **unverified**; their FAQ documents no API. |
| **Claude (Anthropic)** | NOT_CONNECTED until `ANTHROPIC_API_KEY` is set. Test = `GET /v1/models` | Structured outputs (`messages.parse` + zod) for terms extraction and candidate re-scoring. Routing: Haiku 5.5 for simple tasks, Opus 5.5 for complex ones, with server-side refusal fallback. Every call goes through budget checks ($0 default ⇒ skipped). | The deterministic engines (regex terms parser, rule-based compliance, heuristic viral scorer) run without it. |
| Grok (xAI) | NOT_CONNECTED. Test = `GET /v1/models` | adapter test only | not used by any agent |
| **Video service** (local FFmpeg) | Tested live via `/health` | probe, scene/silence analysis, 9:16 render with libass captions + loudnorm, inspection | required for rendering |
| faster-whisper (in video service) | **Not available in build env** (model hosts blocked) | Code path exists (`WITH_WHISPER=1` image). Untested here. | Transcription task is **blocked** with "upload a transcript"; SRT, VTT and plain text are supported. |
| Supabase / Postgres | NOT_CONNECTED until `DATABASE_URL` is set. Test runs a real query. | Full schema + RLS; tested against local Postgres 16 (`npm run test:db`) | local JSON store for dev |
| TikTok publishing | **UNSUPPORTED** (needs an approved developer app + OAuth) | — | manual publish package (download + caption + instructions), then register the URL |
| Instagram publishing | **UNSUPPORTED** (needs Meta app review) | — | same |
| YouTube | NOT_CONNECTED. Test = `channels?mine=true` (read-only) | connection test only. Upload API not wired | upload in YouTube Studio, register the URL |
| Higgsfield | **UNSUPPORTED** at runtime | — | generated media also needs campaign permission + owner budget authorization |
| GitHub / Vercel | NOT_CONNECTED. Real GET tests when tokens are set | dev tooling | — |
| Cloud rendering | **UNSUPPORTED** | — | local FFmpeg only; no paid infrastructure is provisioned |

### Sources consulted for Whop / Content Rewards
- https://docs.whop.com/manage-your-business/growth-marketing/content-rewards
- https://docs.whop.com/memberships-and-access/third-party-apps/content-rewards
- https://docs.whop.com/developer/bounties/run-a-bounty-program
- https://contentrewards.com/faq
- https://apify.com/fayoussef/whop-clipping-campaigns-scraper (a third-party **scraper**: deliberately **not** used, because scraping authenticated or restricted data is prohibited)

## 3. Adding a real integration later
1. Confirm a documented, authorized API exists (link it in `docs`).
2. Add a typed adapter and a `test` that performs a real, side-effect-free request.
3. Keep the manual mode as fallback. Paid calls must go through `assertCanSpend` + `recordExpense`. Publishing must call `verifyApproval` against the current render.
