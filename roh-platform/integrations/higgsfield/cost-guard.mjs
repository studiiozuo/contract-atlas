#!/usr/bin/env node
/**
 * ROH Higgsfield cost guard — pure logic, no network, no generation.
 *
 * Decides which creative-plan items fit inside a pre-approved credit budget and
 * which must go to the owner as a `creative_spend` approval.
 *
 * Usage:
 *   node cost-guard.mjs input.json            # prints JSON result
 *   node cost-guard.mjs --plan creative-plan.json --budget budget.json --estimates estimates.json
 *
 * Input JSON shape:
 *   {
 *     "plan":      { "items": [ { "id": "001-editorial-image-1", "status": "...", "priority": 1 }, ... ] },
 *     "budget":    { "total_credits": 100, "max_credits_per_item": 20, "available_balance": 0 },
 *     "estimates": { "001-editorial-image-1": 4, ... }   // credits, from estimate_image_cost / estimate_video_cost
 *   }
 *
 * Rules (in plan order, or ascending `priority` when given):
 *   - item status starting with "blocked"          -> blocked
 *   - no numeric, non-negative estimate            -> needs_approval (reason: no_estimate)
 *   - estimate > max_credits_per_item              -> needs_approval (reason: over_item_cap)
 *   - running total + estimate > spendable limit    -> needs_approval (reason: over_budget | insufficient_balance)
 *   - otherwise                                     -> fits (running total increases)
 * spendable limit = min(total_credits, available_balance) when available_balance is given.
 * "fits" means "within the budget envelope the owner already approved"; it is not itself an approval.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const isNonNegInt = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

export function evaluatePlan({ plan, budget, estimates }) {
  if (!plan || !Array.isArray(plan.items)) throw new TypeError('plan.items must be an array');
  if (!budget || !isNonNegInt(budget.total_credits)) throw new TypeError('budget.total_credits must be a non-negative number');
  const est = estimates || {};
  const perItemCap = isNonNegInt(budget.max_credits_per_item) ? budget.max_credits_per_item : Infinity;
  const hasBalance = isNonNegInt(budget.available_balance);
  const limit = hasBalance ? Math.min(budget.total_credits, budget.available_balance) : budget.total_credits;
  const limitedByBalance = hasBalance && budget.available_balance < budget.total_credits;

  const ordered = plan.items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const pa = isNonNegInt(a.item.priority) ? a.item.priority : Infinity;
      const pb = isNonNegInt(b.item.priority) ? b.item.priority : Infinity;
      return pa === pb ? a.index - b.index : pa - pb;
    })
    .map((x) => x.item);

  const fits = [];
  const needsApproval = [];
  const blocked = [];
  let committed = 0;
  let requested = 0;

  for (const item of ordered) {
    const id = String(item.id);
    const status = typeof item.status === 'string' ? item.status : '';
    const credits = est[id];
    if (status.toLowerCase().startsWith('blocked')) {
      blocked.push({ id, reason: status });
      continue;
    }
    if (!isNonNegInt(credits)) {
      needsApproval.push({ id, credits: null, reason: 'no_estimate' });
      continue;
    }
    requested += credits;
    if (credits > perItemCap) {
      needsApproval.push({ id, credits, reason: 'over_item_cap' });
      continue;
    }
    if (committed + credits > limit) {
      needsApproval.push({
        id,
        credits,
        reason: limitedByBalance && committed + credits <= budget.total_credits ? 'insufficient_balance' : 'over_budget',
      });
      continue;
    }
    committed += credits;
    fits.push({ id, credits });
  }

  return {
    fits,
    needs_approval: needsApproval,
    blocked,
    totals: {
      budget_credits: budget.total_credits,
      available_balance: hasBalance ? budget.available_balance : null,
      spendable_limit: limit,
      fits_credits: committed,
      requested_credits: requested,
      remaining_after_fits: limit - committed,
    },
  };
}

function parseArgs(argv) {
  const args = { positional: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) args[a.slice(2)] = argv[++i];
    else args.positional.push(a);
  }
  return args;
}

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = parseArgs(process.argv.slice(2));
  let input;
  if (args.positional[0]) input = readJson(args.positional[0]);
  else if (args.plan && args.budget) {
    input = { plan: readJson(args.plan), budget: readJson(args.budget), estimates: args.estimates ? readJson(args.estimates) : {} };
  } else {
    console.error('Usage: node cost-guard.mjs input.json | --plan p.json --budget b.json [--estimates e.json]');
    process.exit(2);
  }
  const result = evaluatePlan(input);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.exit(result.needs_approval.length > 0 ? 1 : 0);
}
