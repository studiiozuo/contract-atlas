# API reference — Studio Command Center

All routes live under `src/app/api/` and run on the server. Every request body is validated with zod, so an unknown or malformed field returns 400. Errors come back as `{ "error": "message" }`.

**Authentication.** Every route requires the signed session cookie set by `POST /api/auth`, except the public ones below. `src/proxy.ts` returns 401 for API calls without a valid session.

Public routes:
- `/api/auth`
- `/api/unsubscribe` (a signed token is the credential)
- `/api/cron/tick` (`Authorization: Bearer $CRON_SECRET`)

**Status codes:**

| Code | Meaning |
|---|---|
| 400 | Validation failed or the body is too large (2 MB JSON limit) |
| 401 | Not signed in, or a bad cron secret |
| 402 | The agent's or the global monthly budget, or its daily run limit, would be exceeded |
| 404 | Unknown record or table |
| 409 | Workflow rule violated, for example: outreach not approved, contact suppressed, protected suppression entry, or the action isn't allowed on demo data |
| 422 | Compliance checks failed (outreach send or approve) |
| 429 | Rate limited, for example login attempts |
| 500 | Unexpected error, which is logged on the server |

## Session
| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/api/auth` | `{ password }` | Checks against `APP_PASSWORD`. Sets an HMAC-signed httpOnly cookie. Rate limited. |
| DELETE | `/api/auth` | – | Signs out. |

## Companies (leads)
| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/api/companies` | – | Lists companies. |
| POST | `/api/companies` | `{ name, website, industry, country?, state?, city?, description? }` | Adds a company by hand, deduplicated by normalized domain. Returns `{company, created}`: 201 when created, 200 when the domain already exists. The website audit runs after the response, via `after()`. |
| GET | `/api/companies/[id]` | – | Returns the company and its related records. |
| PATCH | `/api/companies/[id]` | partial company fields, `stage` | Changing `stage` writes to the pipeline history. Moving a company to `closed_lost` halts its outreach. A website change is checked for domain clashes (409). |
| DELETE | `/api/companies/[id]` | – | Deletes the company and every row tied to it (data deletion). |
| POST | `/api/companies/[id]/actions` | `{ action, packageId?, dueAt?, note? }` | See the actions table below. |
| GET | `/api/companies/[id]/report` | – | Markdown research report (download). |

Actions you can pass to `POST /api/companies/[id]/actions`:

| Action | What it does |
|---|---|
| `refresh` | Re-fetches the company website. Refused for demo companies. |
| `research_contacts` | Collects contacts published on the company's own site. |
| `funding` | Funding research. |
| `competitors` | Competitor research. |
| `social` | Social and YouTube presence. |
| `rescore` | Recomputes the score. |
| `concepts` | Writes 3 creative concepts. |
| `match` | Portfolio matching. |
| `proposal` | Drafts a proposal. Optional `packageId`. |
| `outreach` | Drafts 3 outreach versions. They need approval before sending. |
| `pipeline` | Moves the company into the pipeline. |
| `contacted` | Marks the company as contacted. |
| `followup` | Schedules a follow-up. Takes `dueAt` and `note`. |

## Agents, queue, workflow
| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/api/agents/[id]` | – | Agent config, status, spend and recent runs. |
| POST | `/api/agents/[id]` | `{ op, ... }` | See the operations below. |
| POST | `/api/queue` | – | Drains queued agent tasks now. |
| DELETE | `/api/queue?id=` | – | Cancels a queued task. |
| POST | `/api/workflow` | `{ op }` | `op` is one of:<br>• `run`: runs today's 14-step workflow<br>• `approve`: approves recurring scheduled runs<br>• `revoke`: withdraws that approval |

Operations for `POST /api/agents/[id]`:

| Operation | Fields |
|---|---|
| `start` | `task?`, `wait?` |
| `pause`, `resume`, `stop` | – |
| `configure` | `monthlyBudgetUsd?`, `dailyRunLimit?`, `batchSize?`, `schedule?` (a cron string, or `"off"`) |

## Campaigns (natural-language search)
| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/api/campaigns` | – | Lists campaigns, newest first. |
| POST | `/api/campaigns` | `{ prompt, run=true }` | Parses the prompt with Claude, or with rules when Claude isn't configured, into queries, industries, locations and count. Queues discovery when `run` is true. |
| POST | `/api/campaigns/[id]` | `{ op }` | `op` is `run` or `cancel`. |
| DELETE | `/api/campaigns/[id]` | – | Deletes the campaign. |

## Generic records
`/api/records/[table]` covers the editable tables, for example contacts, funding_events, buying_signals, portfolio_projects, contracts, payments, production_projects, expenses, follow_ups, suppression_list and communication_history. See `src/lib/schemas.ts` for the full list. `system_settings` is never exposed.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/records/[table]?companyId=&limit=` | Returns `{ total, rows }`. |
| POST | `/api/records/[table]` | Body validated by the table's schema in `src/lib/schemas.ts`. Side effects:<br>• Payments and production projects take `companyId` from their contract.<br>• A communication with outcome responded, declined or unsubscribed halts the company's outreach.<br>• A suppression entry halts outreach for the matching companies.<br>• New contacts, funding events or buying signals rescore the company. |
| PATCH | `/api/records/[table]/[id]` | Updates only the keys you send. Defaults never overwrite stored values. |
| DELETE | `/api/records/[table]/[id]` | Suppression entries with reason `unsubscribed` can't be deleted (409). |

## Proposals
| Method | Path | Body | Notes |
|---|---|---|---|
| PATCH | `/api/proposals/[id]` | `{ op, ... }` | See the operations below. |
| DELETE | `/api/proposals/[id]` | – | Deletes the proposal. |
| GET | `/api/proposals/[id]/pdf` | – | PDF export (`application/pdf`). |

Operations for `PATCH /api/proposals/[id]`:

| Operation | Effect |
|---|---|
| `save` | Saves `title`, `lineItems`, `cost` and `body`. |
| `approve` | Operator review. Required before the proposal can be marked sent. |
| `mark_sent` | Marks the proposal as sent. |
| `accepted` | Marks it accepted and moves the company forward to `negotiating`. Record the contract on the Revenue page. |
| `rejected` | Marks it rejected. |
| `reopen` | Reopens it. |

## Outreach
`POST /api/outreach/[id]` with `{ op, ... }`:

| Operation | Effect |
|---|---|
| `save` | Saves `to`, `subject` and `body`, then re-runs the compliance checks. |
| `recheck` | Re-runs the compliance checks. |
| `approve` | Requires every check to pass (422 otherwise). |
| `reject` | Rejects the draft. |
| `send` | Sends through Resend. Only for approved drafts with passing checks, a recipient that isn't suppressed, and a company that isn't demo or halted. Adds the `List-Unsubscribe` headers. |
| `mark_sent` | For drafts you sent by hand, for example on LinkedIn. |

## Settings, demo, status, live
| Method | Path | Notes |
|---|---|---|
| GET / PATCH | `/api/settings` | Studio identity, cost controls (default $100/month), packages, workflow targets and schedule, discovery defaults. |
| POST / DELETE | `/api/demo` | Loads or clears demonstration data. Demo rows are flagged `demo: true` and use `.example` domains. |
| GET | `/api/status` | Shows which integrations are configured. Reports booleans only, never key values. |
| GET | `/api/live` | Change token (`{version, count}`) that dashboards poll every 15 seconds. |

## Files and exports
| Method | Path | Notes |
|---|---|---|
| POST | `/api/upload` | Multipart field `file`, up to 50 MB. The type is checked against an image/video allowlist. Stored in the Supabase Storage `portfolio` bucket, or in `.data/uploads` locally. |
| GET | `/api/files/[name]` | Serves a locally stored upload. The name is checked, so path traversal isn't possible. |
| GET | `/api/export/[table]?format=csv\|json` | Exports a table. |

## Public
| Method | Path | Notes |
|---|---|---|
| POST | `/api/unsubscribe?t=<signed token>` | One-click unsubscribe (RFC 8058). Adds the address to the suppression list and halts outreach. The `/unsubscribe` page offers the same action in a browser. |
| GET | `/api/cron/tick` | Needs `Authorization: Bearer $CRON_SECRET`. Runs due agent schedules. These only run once the operator has approved recurring workflows and only within budget. It then drains the queue and re-checks follow-ups. |
