# ROH abilities (WordPress Abilities API)

Registered by `roh-expedition-engine`
(`includes/class-abilities.php`) **only when the Abilities API exists**
(WordPress core ≥ 6.9): `Abilities::init()` returns early unless
`function_exists( 'wp_register_ability' )`. The category `roh` is registered on
`wp_abilities_api_categories_init` (if `wp_register_ability_category` exists)
and abilities on `wp_abilities_api_init`. On older WordPress (the build session
ran 6.7-alpha) nothing is registered and nothing breaks.

**Status: never exercised** — no WordPress ≥ 6.9 environment and no MCP Adapter
were available. Verify hook names and argument keys against the installed
WordPress version. Exposed to MCP clients through the official MCP Adapter
(`mcp-adapter`) or, on WordPress.com/Jetpack-connected sites, the
remote-ability tools.

Rollout: **read-only first.** Write abilities may only create *requests*
(tasks/approvals) — never spend, publish or contact anyone.

## Registered now (read-only)

| Ability | Permission | Input | Output | Backed by |
|---|---|---|---|---|
| `roh/get-expeditions` | public (`__return_true`) | `{ "status"?: one of Expeditions::STATUSES }` | expedition arrays (CONTRACT shape) each with `funding` (public-safe summary) | `roh_get_expeditions()`, `roh_get_funding_summary()` |
| `roh/get-funding-summary` | public | `{ "expedition_id": "^\d{3}$" }` | funding summary shape (settled vs pending, `is_demo`) | `roh_get_funding_summary()` |
| `roh/get-owner-dashboard` | `roh_manage_finances` | none | private financial dashboard | `Funding::owner_dashboard()` |

All three carry `meta.annotations.readonly = true`.

Note: `roh/get-owner-dashboard` is annotated `mcp.public = true` but is
permission-gated; ensure the MCP user's role has `roh_manage_finances` only if
it should see private finances.

## Planned (not yet registered anywhere)

| Ability | Kind | Permission | Input | Output |
|---|---|---|---|---|
| `roh/create-agent-task` | write — queues work only, non-destructive | `roh_manage_agents` | `{ "agent": "archivist", "title": string, "instructions": string, "executor"?: "internal"\|"claude_code" }` | `{ "task_id": int }` |

It belongs with roh-agent-hq's task queue (register only when HQ is active),
must be audited with `roh_audit()`, and any consequential follow-up goes
through `roh_request_approval()`.
