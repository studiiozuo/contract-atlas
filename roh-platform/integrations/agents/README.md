# ROH agents — external Claude Code worker

`worker.mjs` processes **`claude_code`** tasks from the ROH Expedition HQ queue (plugin `roh-agent-hq`).
Internal tasks (`treasurer/reconcile`, `compliance-guardian/scan_claims`, `merchant/inventory_report`,
`creative-studio/cost_estimate`, `commander/daily_queue`) run inside WordPress and are never touched here.

Node 20+, no dependencies.

## Flow

1. `GET  /wp-json/roh/v1/admin/tasks?executor=claude_code&status[]=queued` (needs `roh_view_dashboard`)
2. `POST /wp-json/roh/v1/admin/tasks/{id}/claim` `{worker_id, lease_seconds}` (needs `roh_manage_agents`) —
   atomic; the task gets a lease (default 1800 s). An expired lease re-queues the task (max 3 attempts, then `failed`).
3. Run Claude Code headless, prompt on stdin:
   ```
   claude -p --output-format json \
     --system-prompt "<agents/<agent>.md without front matter>" \
     --json-schema '<result schema>' --max-budget-usd 2 \
     --disallowedTools Bash,Edit,Write,NotebookEdit \
     --allowedTools <tools from the agent's front matter>
   ```
   Flag names were checked against the locally installed `claude --help` (`-p/--print`, `--output-format json`,
   `--system-prompt`, `--json-schema`, `--max-budget-usd`, `--allowedTools`, `--disallowedTools`).
4. `POST /wp-json/roh/v1/admin/tasks/{id}/complete` with `{worker_id, result, cost_minor, tokens, log}` or
   `{worker_id, error}`. The server validates `result` against the schema below; invalid results count as a failed
   attempt. `requires_approval` entries become owner approvals (task → `needs_approval`); `next_tasks` are stored as
   suggestions (auto-queued only if the option `roh_hq_auto_queue_next_tasks` is enabled).

### Result schema

```json
{ "summary": "non-empty string", "outputs": [], "citations": [], "requires_approval": [], "next_tasks": [] }
```

`requires_approval[]` items: `{type, title, payload?, amount_minor?, currency?}` with `type` one of
`creative_spend, website_publication, product_publication, supplier_outreach, production_expense,
travel_expense, public_statement, milestone_transition`. Creative Studio outputs of `{"type":"asset", "path":
"/roh-assets/<collection>/...", ...}` are added to the asset registry.

## Setup

1. In WordPress: create a dedicated user with role **ROH Owner** (or an admin), then
   *Users → Profile → Application Passwords* → create one named `roh-worker`.
   Application passwords require HTTPS unless `WP_ENVIRONMENT_TYPE` is `local`.
2. Environment (never commit these):
   ```bash
   export ROH_WP_URL=https://staging.example.com
   export ROH_WP_USER=roh-worker
   export ROH_WP_APP_PASSWORD='xxxx xxxx xxxx xxxx xxxx xxxx'
   # optional
   export ROH_CLAUDE_BIN=claude ROH_WORKER_LEASE_SECONDS=1800 ROH_WORKER_TIMEOUT_SECONDS=1500 ROH_WORKER_MAX_BUDGET_USD=2
   ```
3. `claude` must be on `PATH` and logged in. If it is not, set `ROH_CLAUDE_BIN`; the worker reports
   `'claude' not found on PATH` to the task as an error (attempt consumed) instead of crashing.
4. Creative Studio tasks need the Higgsfield MCP server configured for the `claude` CLI that the worker runs
   (e.g. via your Claude Code MCP settings). The worker passes the `mcp__Higgsfield__*` tool names from
   `agents/creative-studio.md` as `--allowedTools`; it never generates without an approved `creative_spend`.

## Usage

```bash
node integrations/agents/worker.mjs --dry-run --max 5      # list what would be claimed + the exact command; no claim, no run
node integrations/agents/worker.mjs                        # process one task
node integrations/agents/worker.mjs --max 3 --agent archivist
node integrations/agents/worker.mjs --loop 300             # poll every 5 minutes
(cd integrations/agents && node --test)                    # unit tests
node integrations/agents/generate-agent-docs.mjs [--check] # regenerate / drift-check agents/*.md from data/agents.json
```

## Verified (build session)

- Unit tests: `node --test` — 4/4 pass.
- End-to-end against the local staging WordPress (`php -S`, application password, a **fake** `claude` script that
  prints a `--output-format json` result): dry-run listed the task; a real run claimed it, passed the agent prompt
  and schema, posted the result, and the task moved to `needs_approval` with a run row (tokens 1500, cost 3 minor
  units). A missing binary was reported as a worker error and the task re-queued (attempt 1/3).
- **Not run:** the real `claude` CLI (it was installed but not invoked, to avoid spend). The JSON shape is parsed
  defensively: `structured_output` when present, otherwise the first JSON object in `result`.
