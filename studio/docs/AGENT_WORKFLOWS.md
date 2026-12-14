# Agent workflows

Each agent is a set of functions in `app/agents/`. Every run is recorded in `studio_agent_runs`, which is what the Agent Activity view shows: only recorded events, never placeholder activity. "Manual" means a person does the step in a vendor's own tool and records the result in the dashboard.

| # | Agent | Mode | Inputs → outputs | Gate |
|---|---|---|---|---|
| 1 | Studio Director | automated | Daily config → runs 2→3→4→6 and reports processed, skipped and errors | Operating budget; off until enabled |
| 2 | Business Discovery | automated | Industry + location → prospects (Google Places, Claude web research keeping only URLs actually returned by search, or CSV). Deduped by domain → place id → name+city | Operating budget |
| 3 | Lead Intelligence | automated | Prospect website (robots.txt respected, SSRF-guarded) → evidence with sources, then a score: industry fit 25, marketing activity 20, contactability 20, visual need 20, promotion signals 15. Missing evidence scores 0. Qualified at ≥ threshold (default 60). | — |
| 4 | Creative Opportunity | automated | Qualified prospect → 3 concepts + package recommendation (Claude, or the industry playbook, labelled "playbook") | Operating budget |
| 5 | Demo Studio | automated | Concept → 15s script + 3-frame storyboard; watermarked concept-art jobs | Paid generation approval |
| 6 | Outreach | automated | Prospect + concept → personalised email with private preview link and unsubscribe footer | **External outreach approval**; compliance re-checked at send |
| 7 | Sales Conversion | automated | Inquiry → reply draft (escalates negotiation); proposal with checkout link | Discount approval creates a single-use coupon |
| 8 | Customer Onboarding | automated | Verified order → project(s), portal link (Woo customer note), onboarding form, permissions confirmation, brief | Verified payment |
| 9 | Scriptwriter | automated | Brief → script whose timing (±0.5s), contiguity and words per second (≤2.5) are validated, with one corrective retry | Founder approves script |
| 10 | Storyboard Director | automated | Script → timed scenes (≤10s each) with prompts and a render estimate | Storyboard approval (+ client approval on Premium) |
| 11 | Character & Brand Designer | **manual** | Reference sheets and consistency notes, stored per project | — |
| 12 | Animation Production | **manual** | Render jobs per scene → run in Higgsfield/OpenArt → register result and actual cost | Approved production budget + paid generation approval; overrun approval |
| 13 | Post-Production | automated | Scenes + licensed music + VO + logo → FFmpeg master (-14 LUFS, burned subtitles, CTA) and 16:9 / 9:16 / 1:1 / 4:5 exports | Licensed music; VO when included |
| 14 | Quality Assurance | automated + checklist | Duration, resolution, loudness, audio, formats, subtitle coverage ≥98% and permissions, plus 4 founder visual checks; a failure returns the project to animation or editing | — |
| 15 | Customer Retention | automated | Delivery, revisions (billable beyond the allowance), portfolio permission, follow-on recommendations | Publish approval |
| 16 | Financial Controller | automated | Ledger → revenue, MRR, fees, costs, margins per project and package, cost per lead, outstanding | — |

## Daily workflow (Studio Director)

1. Discover up to `discover_limit` (default 100) businesses across the configured industries and locations.
2. Analyse and score them. Pick the top `select_top` (default 20) qualified businesses that have no concepts yet.
3. Write concepts for those businesses.
4. Draft outreach into the approval queue. Nothing is sent.
5. Report discovered, scored, qualified, drafted, skipped and errored counts and spend.

It stops cleanly when the operating budget is reached. It never sends, buys or publishes.

## Order to delivery

`Payment Verified → Onboarding → Brief → Script → Script Approval → Storyboard → Storyboard Approval → Asset Creation → Animation → Editing → QA → Client Review → Revision → Delivery`
