# ROH Financial Model — Expedition Funding Ledger

Status: **specification matching the engine calculator**
(`wordpress/plugins/roh-expedition-engine/includes/class-allocation-calculator.php`,
tested by `tests/php/engine/test-calculator.php`). The ledger table is
`{$wpdb->prefix}roh_funding_ledger` (see `docs/CONTRACT.md`). If this document
and the code disagree, treat it as a bug: fix one or the other deliberately.

> **Customers are not investors.** A ROH purchase is a commercial purchase of
> merchandise. Customers receive the merchandise they ordered and nothing else:
> no equity, no profit share, no interest, no repayment, no control over funds
> and no financial return of any kind. Passport votes are non-binding community
> feedback. Only the stated eligible portion of net merchandise contribution is
> allocated to expeditions.

## 1. Principles

1. **Integer minor units only.** Every amount is an integer number of cents
   with an ISO-4217 `currency`. No floats are stored. Percentages are integer
   **basis points** (bp, 10000 = 100 %). `Money::apply_bp(a, bp) = floor(a × bp / 10000)`
   using integer arithmetic.
2. **Per line item.** Figures are computed for each WooCommerce order line,
   because each product carries its own `_roh_expedition_id`. Lines without an
   expedition ID are never allocated (they still take part in proration).
3. **Append-only ledger with delta postings** (§4).
4. **Taxes are not revenue.** All inputs are ex-tax; collected tax never
   enters any formula.
5. **Conservative public figures.** Progress, milestones and the homepage
   tracker use **settled** expedition allocation only.
6. **Estimates are flagged** with `cost_is_estimate = 1` on the ledger row.

## 2. Inputs

### Per line

| Field | Source |
|---|---|
| `subtotal` → `gross_revenue` | line subtotal before discounts, ex-tax |
| `total` | line total after discounts, ex-tax; `discounts = subtotal − total` |
| `refunded_amount`, `refunded_qty` | WooCommerce refunds against the line (ex-tax) |
| `unit_cost` | product/variation meta `_roh_production_cost`; `_roh_cost_is_estimate = 1` flags it. If missing, fallback estimate `floor(total × fallback_cost_bp / 10000)` (default 4000 bp), always flagged |
| `qty` | quantity |

### Per order

| Field | Source / default |
|---|---|
| `processing_fee` | **actual** gateway fee from order meta (e.g. `_stripe_fee` written by the WooCommerce Stripe Gateway) when present; else estimate `floor(order_paid_total × fee_estimate_bp / 10000) + fee_estimate_fixed`, default **290 bp + 30** |
| `order_paid_total` | Σ line totals + shipping charged (ex-tax) |
| `chargeback_fee` | dispute fee, added to `processing_fee` on chargeback |
| `fulfillment` | actual if recorded (`fulfillment_actual`); else estimate **250 per order + 100 per unit** |
| shipping subsidy | `max(0, shipping_actual − shipping_charged)`, **added to fulfillment** when `shipping_actual` is known |
| `fulfilled` | whether the order has shipped |

### Proration (order → lines)

The order fee and the order fulfillment cost are split across lines by line
`total` (post-discount) with the **largest-remainder method**: each line gets
`floor(amount × total_i / Σ total)`, and the leftover cents go one each to the
lines with the largest fractional parts. The parts always sum exactly to the
order amount.

### Settings

| Setting | Default | Where |
|---|---|---|
| `allocation_bp` | 7000 (`ROH_ALLOCATION_BP`) | engine settings; per-expedition override `allocation_bp_by_exp` |
| `reserve_bp` | 500 (`ROH_RESERVE_BP`) | engine settings |
| `fee_estimate_bp` / `fee_estimate_fixed` | 290 / 30 | engine settings |
| `fulfillment_per_order` / `fulfillment_per_item` | 250 / 100 | engine settings |
| `fallback_cost_bp` | 4000 | engine settings |
| settlement delay | 0 = disabled (`roh_settlement_delay_days`, env `ROH_SETTLEMENT_DELAY_DAYS`) | engine option |

## 3. Formulas — target state of one line (paid orders)

```
gross_revenue    = subtotal
discounts        = subtotal − total
refunds          = refunded_amount            (chargeback ⇒ refunds = total)
production_cost  = units_costed × unit_cost
processing_fee   = prorated order fee
fulfillment_cost = prorated order fulfillment

pre_reserve      = total − refunds − production_cost − processing_fee − fulfillment_cost
                 ( = gross_revenue − discounts − refunds − production_cost − processing_fee − fulfillment_cost )
reserve_amount   = pre_reserve > 0 ? floor(pre_reserve × reserve_bp / 10000) : 0
net_contribution = pre_reserve − reserve_amount
expedition_allocation = net_contribution > 0 ? floor(net_contribution × allocation_bp / 10000) : 0
operating_allocation  = net_contribution − expedition_allocation
```

Production-cost rules (`units_costed`):

- Order **shipped**: all units are costed (refund after shipping keeps production cost).
- **Not shipped**: refunded units are treated as not produced (`qty − refunded_qty`);
  if the line is fully refunded, `units_costed = 0`.

Fulfillment rules: fulfillment is incurred when shipped, or expected when paid
and **not fully refunded**. A fully refunded, unshipped order carries no
fulfillment cost. Gateways generally keep the original fee on refunds, so the
fee stays.

Chargeback: treated as a full refund of every line plus `chargeback_fee`
added to the order processing fee.

Unpaid / failed / cancelled orders: every amount is 0 (so a cancellation
after payment reverses everything via deltas).

Invariants (checked by `Allocation_Calculator::check_invariants`):
`net = gross − discounts − refunds − production − fee − fulfillment − reserve`;
`expedition + operating = net`; `expedition ≥ 0`. Losses are absorbed by
operating funds, never by an expedition. Rounding residue stays in operating.

## 4. Append-only ledger with delta postings

On every order event (payment, status change, refund, shipment, chargeback,
cost correction) the engine (`Ledger::sync_order()`):

1. Builds a normalised order snapshot and computes each line's **target state**.
2. Sums all rows already posted for that line (`order_id`, `order_line_id`).
3. Appends **one row with `target − posted`** for every amount column, only if
   something differs. Each row has a unique `idempotency_key`, so a repeated
   event cannot post twice.

Therefore re-processing is idempotent; refunds, partial refunds, cancellations
and chargebacks appear as **negative delta entries**; nothing is edited in
place except settlement bookkeeping (below).

Ledger columns (from `class-schema.php`): `ledger_entry_id, idempotency_key
(unique), order_id, order_line_id, expedition_id, product_id, sku, quantity,
currency, gross_revenue, discounts, refunds, production_cost, processing_fee,
fulfillment_cost, reserve_amount, net_contribution, expedition_allocation,
operating_allocation, cost_is_estimate, transaction_status,
settlement_status, reconciliation_status, source_event, customer_ref, is_demo,
meta, created_at, settled_at`. `customer_ref` is an HMAC hash — never an
email address. After each append the engine fires
`do_action( 'roh_ledger_entry_recorded', $entry )`.

### Settlement

`settlement_status`: `pending` → `settled`. A row becomes settled by:

1. a signed webhook `POST /wp-json/roh/v1/webhooks/settlement` — header
   `ROH-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "t.body" with ROH_WEBHOOK_SECRET>`,
   300 s timestamp tolerance, deduplicated by `event_id` in
   `roh_webhook_events` (a repeated event is acknowledged and ignored);
2. manual cash reconciliation by a user with `roh_manage_finances` in admin
   (audited); or
3. optional auto-maturity after N days (`roh_settlement_delay_days`;
   default `0` = disabled).

Negative deltas inherit `pending` if the line has no settled entries yet;
otherwise they are recorded `settled` immediately, so reversals reduce
public figures at once.

## 5. Reporting figures (kept separate — never blended)

| Figure | Definition | Public? |
|---|---|---|
| Gross merchandise sales | Σ `gross_revenue − discounts − refunds` | yes (settled) |
| Net contribution | Σ `net_contribution` | admin |
| Allocated (total) | Σ `expedition_allocation`, all states | admin |
| Allocated settled | Σ `expedition_allocation` where `settled` | **yes — drives progress and milestones** |
| Allocated pending | total − settled | admin; never shown as available |
| Committed | approved budget lines (`roh_expedition_budgets.committed_minor`) | admin |
| Spent | `spent_minor` | admin / public summary |
| Available cash | `max(0, allocated_settled − spent − (committed − spent))` | admin |

`progress_pct` = `allocated_settled / budget_target`, capped at 100. Milestone
thresholds (`data/seed/expeditions.json` → `milestone_template`) compare to
`allocated_settled`; reaching one makes a milestone eligible, and the
transition still needs a `milestone_transition` approval.

Allocated funds are a bookkeeping designation within the business's own
accounts unless the owner moves them to a segregated account. Public pages
must not imply escrow, trust, donation or charitable status.

## 6. Worked example (engine defaults)

Order with two lines, no shipping charged, no actual fee/fulfillment recorded
yet (estimates), not yet shipped:

| Line | SKU | Expedition | subtotal | 10 % discount | total | unit cost (estimate) |
|---|---|---|---:|---:|---:|---:|
| CLAY & FIRE Heritage T-Shirt | `ROH-001-TEE-BLK-M` | 001 | 4500 | 450 | 4050 | 1400 |
| MENDED HISTORY Heritage Hoodie | `ROH-002-HOOD-BLK-L` | 002 | 8500 | 850 | 7650 | 2800 |
| **Order** | | | 13000 | 1300 | **11700** | |

Tax, if any, is charged on top and appears nowhere below.

### 6.1 Order-level estimates and proration

- Fee: `floor(11700 × 290 / 10000) + 30 = floor(339.3) + 30 = 339 + 30` = **369**
- Fulfillment: `250 + 2 units × 100` = **450**

| Split | tee exact | hoodie exact | floors | leftover → | final tee / hoodie |
|---|---:|---:|---|---|---|
| fee 369 | 127.731 | 241.269 | 127 / 241 | 1 → tee (.731 > .269) | **128 / 241** |
| fulfillment 450 | 155.769 | 294.231 | 155 / 294 | 1 → tee (.769 > .231) | **156 / 294** |

### 6.2 Sale posting (first rows, `pending`, `cost_is_estimate = 1`)

| Column | Tee (001) | Hoodie (002) | Total |
|---|---:|---:|---:|
| gross_revenue | 4500 | 8500 | 13000 |
| discounts | 450 | 850 | 1300 |
| refunds | 0 | 0 | 0 |
| production_cost | 1400 | 2800 | 4200 |
| processing_fee | 128 | 241 | 369 |
| fulfillment_cost | 156 | 294 | 450 |
| *pre_reserve* | 2366 | 4315 | 6681 |
| reserve_amount (floor 5 %) | 118 (118.3) | 215 (215.75) | 333 |
| **net_contribution** | 2248 | 4100 | 6348 |
| **expedition_allocation** (floor 70 %) | 1573 (1573.6) | 2870 (2870.0) | 4443 |
| operating_allocation | 675 | 1230 | 1905 |

Check: tee `4500 − 450 − 0 − 1400 − 128 − 156 = 2366`, `2366 − 118 = 2248`,
`1573 + 675 = 2248`. Hoodie `8500 − 850 − 2800 − 241 − 294 = 4315`,
`4315 − 215 = 4100`, `2870 + 1230 = 4100`. ✔

Nothing moves on the public progress bars until these rows are `settled`.
After settlement: expedition 001 `allocated_settled` +1573, 002 +2870.

### 6.3 Full refund of the tee before shipping

The tee line is refunded in full (4050) before the order ships. New target
state for the tee:

- `refunds = 4050`
- `production_cost = 0` (unshipped and fully refunded ⇒ treated as not produced)
- `processing_fee = 128` (gateway keeps the fee), `fulfillment_cost = 156`
  (the order is not fully refunded, so fulfillment is still expected)

```
pre_reserve = 4500 − 450 − 4050 − 0 − 128 − 156 = −284
reserve     = 0              (pre_reserve ≤ 0)
net         = −284
expedition  = 0              (net ≤ 0)
operating   = −284
```

Delta row appended for the tee line:

| Column | Posted | Target | **Delta** |
|---|---:|---:|---:|
| gross_revenue | 4500 | 4500 | 0 |
| discounts | 450 | 450 | 0 |
| refunds | 0 | 4050 | **+4050** |
| production_cost | 1400 | 0 | **−1400** |
| processing_fee | 128 | 128 | 0 |
| fulfillment_cost | 156 | 156 | 0 |
| reserve_amount | 118 | 0 | **−118** |
| net_contribution | 2248 | −284 | **−2532** |
| expedition_allocation | 1573 | 0 | **−1573** |
| operating_allocation | 675 | −284 | **−959** |

Check: `−1573 + −959 = −2532` ✔. The hoodie line's target is unchanged, so no
row is written for it, and re-running the sync writes nothing. The delta is
`settled` immediately if the tee line already had settled entries, otherwise
`pending`.

Order after the refund: net contribution `−284 + 4100 = 3816`; expedition
allocation `0 + 2870 = 2870` (all to 002); operating `−284 + 1230 = 946`.

If the same refund happened **after shipping**, production cost (1400) would
remain and the tee line's net would be `4500 − 450 − 4050 − 1400 − 128 − 156 = −1684`
(expedition 0, operating −1684).

### 6.4 Chargeback

A chargeback sets every line to fully refunded and adds the dispute fee to
the order processing fee, which is re-prorated. Expedition allocations go to
0; the loss is borne by operating funds. If the dispute is won, a new positive
delta is posted and must settle again.

## 7. Policy changes

Changing a percentage never rewrites posted rows. It affects target states
computed afterwards — note that a later re-sync of an old order would post a
delta under the new settings. Any settings change is written to
`roh_audit_log`; whether old orders may be re-synced after a change is an
explicit owner decision.

## 8. What the public sees

- Expedition progress = settled allocation / budget target.
- "Verified supporters" = distinct `customer_ref`s with a settled,
  non-refunded line (count only).
- Demo figures carry **"DEMO DATA — not real transactions"** (`is_demo = 1`
  rows must never be mixed into real figures; verify in engine queries).
- No fabricated or rounded-up figures, no "almost funded" pressure copy.
