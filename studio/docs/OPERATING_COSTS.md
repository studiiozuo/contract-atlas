# Operating cost estimates

These are **planning estimates, not quotes**. The ledger records actual spend: Claude usage is metered from each API response, and Places requests are counted at your configured rate. Confirm every vendor price on the vendor's own pricing page before relying on it. Where I could not verify a price, it is left for you to fill in rather than guessed.

## Variable costs (count against the monthly operating budget, default $100)

| Item | Unit price used | Per-unit assumption | Estimate |
|---|---|---|---|
| Claude (default model) | $4 / M input tokens, $20 / M output tokens | Concepts ≈ 3k in + 2.5k out (incl. thinking) | ≈ $0.06 per qualified lead |
| | | Outreach draft ≈ 2k in + 1.2k out | ≈ $0.03 per email |
| Claude web search (research discovery) | $0.01 per search | Up to 5 searches + tokens per research call | ≈ $0.15–0.40 per call |
| Google Places Text Search | Setting `places_cost_per_request_usd`, default $0.035. **Verify against your Google billing; free monthly credits may apply.** | Up to 20 results per request | ≈ $0.20 per 100 businesses |
| Website analysis and scoring | Free (direct HTTP, deterministic scoring) | — | $0 |

**Daily workflow at the default targets** (100 discovered, 20 selected), 22 working days a month:

- Discovery via Places: about $0.20/day, or ≈ $4–5/month.
- Concepts and outreach for 20 leads: about $1.80/day, or ≈ $40/month.
- **Total ≈ $45–50/month**, leaving headroom under the $100 budget for replies, demos and retries. If you switch discovery to Claude research instead of Places, expect roughly $3–8/day more. Watch the Finance view and lower `select_top` if needed. The budget guard stops new spend at the limit either way.

## Per-project production costs (charged to the project's approved production budget)

| Item | Estimate |
|---|---|
| Claude: brief + script + storyboard | ≈ $0.10–0.30 per video |
| Scene renders (Higgsfield / OpenArt) | **Your rate × seconds × scenes × 2.0 attempt allowance.** Set the rates from your plan in Settings; the app will not estimate without them. |
| Voiceover (ElevenLabs or licensed VO) | Your rate per 1k characters × script length |
| Music | Licence cost (subscription or per track), entered as a manual cost |
| Payment processing | Actual Stripe fee read from the order when WooCommerce stores it. Otherwise estimated with the Settings values (default 2.9% + $0.30), e.g. ≈ $11.87 on a $399 order |

The production budget defaults to a percentage of the package price (`production_budget_pct` in the catalog), so every project starts with a known spend ceiling. The Finance view flags projects whose margin falls below the package's `target_margin_pct`.

## Fixed costs (fill in from your plans)

| Service | Notes | Monthly |
|---|---|---|
| API hosting (one small container) | Any container host | $____ |
| Supabase | Free tier may suffice early; check storage and egress limits | $____ |
| WordPress hosting + WooCommerce | Needs plugin support | $____ |
| Domain + business email | | $____ |
| Higgsfield plan / credits | Current plan: Plus, **0 credits** at build time | $____ |
| Music licensing | | $____ |
| ElevenLabs (optional) | | $____ |
| WooCommerce Subscriptions (optional, for recurring Monthly billing) | | $____ |

Record subscriptions in **Finance → Ledger** (kind Subscription). Costs recorded without a project count against the same monthly operating budget as Claude and Places, so in bootstrap mode the $100 covers subscriptions too. If fixed plans take most of it, lower `select_top` or raise the budget. Any new subscription first goes through **Settings → Request a new subscription** for approval.
