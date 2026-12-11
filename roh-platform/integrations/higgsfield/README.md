# Higgsfield creative integration

**Status: blocked.** The four founding garment design boards have not been
uploaded, the Higgsfield balance is **0 credits** (plan "plus"), and the
Higgsfield CLI is not installed. Nothing has been generated and no cost has
been incurred.

## Files

| File | Purpose |
|---|---|
| `creative-plan.json` | 48 planned deliverables (12 per collection × 4): homepage trailer, 15 s collection trailer, 3 vertical clips, 3 editorial images, 2 product detail images, 1 YouTube thumbnail concept, 1 social carousel. Every prompt references the uploaded design board and carries fidelity instructions. |
| `asset-metadata.schema.json` | Metadata recorded for every generated asset (mirror of `data/schemas/asset-metadata.schema.json`). |
| `cost-guard.mjs` | Pure function `evaluatePlan({plan, budget, estimates})` → `fits`, `needs_approval`, `blocked`. CLI exits 1 when anything needs approval. |
| `cost-guard.test.mjs` | Tests: `node --test` in this directory. |

## Workflow (every batch)

1. **Prerequisites.** Design board for the collection exists at
   `assets/references/<collection-slug>/design-board.png` (front + back),
   with the owner's confirmation that it is the final board. Update the
   item's `status` from `blocked…` to `ready`.
2. **Read balance** — MCP `balance` (or `show_plans_and_credits`).
3. **Estimate** — `estimate_image_cost` / `estimate_video_cost` for each item
   with the exact model, resolution, duration and count you will use. Write
   results to `estimates.json` (`{ "<item id>": credits }`).
4. **Compare to budget** —
   ```bash
   node cost-guard.mjs --plan creative-plan.json \
     --budget budget.json --estimates estimates.json
   ```
   `budget.json`: `{ "total_credits": $HIGGSFIELD_CREDIT_BUDGET,
   "max_credits_per_item": $HIGGSFIELD_MAX_CREDITS_PER_ITEM,
   "available_balance": <from step 2> }`.
5. **Approval** — create a `creative_spend` approval in HQ with the item
   list, estimates, total and the cost-guard output. Wait for `approved`.
   Items in `needs_approval` need explicit owner sign-off; purchasing
   credits is the owner's action, never the agent's.
6. **Small test batch** — upload the board (`media_upload` →
   `media_confirm`), generate 1–2 items first (`generate_image` /
   `generate_video`, `jobs_wait` with short timeouts). Pass a `max_credits`
   no higher than the approved estimate where the tool supports it.
7. **Review** — The Designer (with the Creative Studio) and the owner check garment fidelity:
   typography, print artwork, colour, placement, front/back. Reject anything
   that changes the design. Check for unintended real-person likeness,
   cultural misrepresentation and artefact/antiquity imagery.
8. **Register asset** — save the file under `assets/approved/…` (raw outputs
   in `assets/**/raw/`, git-ignored), and register it in
   `roh_asset_registry` with metadata validating against
   `asset-metadata.schema.json` (model, prompt, reference images, job id,
   credits, approval id, AI label, review result).
9. Only then continue with the rest of the approved batch.

## Prompt rules

- Every prompt names the uploaded design board as the image reference.
- Preserve typography, print artwork, garment colour, print placement and
  front/back exactly. Do not invent text or translate scripts.
- No real people presented as artisans; no fake documentary footage; no
  antiquities or protected wildlife materials as props.
- Published outputs carry **"AI-generated concept — not documentary footage"**.
