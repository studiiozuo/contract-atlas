import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluatePlan } from './cost-guard.mjs';

const items = (ids, extra = {}) => ({ items: ids.map((id) => ({ id, status: 'draft', ...extra })) });

test('items within budget fit, in order, until the budget is exhausted', () => {
  const r = evaluatePlan({
    plan: items(['a', 'b', 'c']),
    budget: { total_credits: 10 },
    estimates: { a: 4, b: 5, c: 3 },
  });
  assert.deepEqual(r.fits.map((x) => x.id), ['a', 'b']);
  assert.deepEqual(r.needs_approval, [{ id: 'c', credits: 3, reason: 'over_budget' }]);
  assert.equal(r.totals.fits_credits, 9);
  assert.equal(r.totals.remaining_after_fits, 1);
  assert.equal(r.totals.requested_credits, 12);
});

test('a smaller later item can still fit after a larger one is rejected', () => {
  const r = evaluatePlan({ plan: items(['big', 'small']), budget: { total_credits: 5 }, estimates: { big: 6, small: 2 } });
  assert.deepEqual(r.fits, [{ id: 'small', credits: 2 }]);
  assert.equal(r.needs_approval[0].id, 'big');
});

test('per-item cap and missing estimates need approval', () => {
  const r = evaluatePlan({
    plan: items(['x', 'y', 'z']),
    budget: { total_credits: 100, max_credits_per_item: 10 },
    estimates: { x: 11, z: -1 },
  });
  assert.deepEqual(r.fits, []);
  assert.deepEqual(r.needs_approval, [
    { id: 'x', credits: 11, reason: 'over_item_cap' },
    { id: 'y', credits: null, reason: 'no_estimate' },
    { id: 'z', credits: null, reason: 'no_estimate' },
  ]);
});

test('zero balance means nothing fits even with a budget', () => {
  const r = evaluatePlan({ plan: items(['a']), budget: { total_credits: 50, available_balance: 0 }, estimates: { a: 1 } });
  assert.deepEqual(r.fits, []);
  assert.deepEqual(r.needs_approval, [{ id: 'a', credits: 1, reason: 'insufficient_balance' }]);
  assert.equal(r.totals.spendable_limit, 0);
});

test('blocked items are reported separately and never fit', () => {
  const r = evaluatePlan({
    plan: { items: [{ id: 'a', status: 'blocked: design boards not uploaded; 0 credits' }] },
    budget: { total_credits: 100 },
    estimates: { a: 1 },
  });
  assert.equal(r.blocked.length, 1);
  assert.equal(r.fits.length, 0);
});

test('priority ordering is respected, ties keep plan order', () => {
  const r = evaluatePlan({
    plan: { items: [{ id: 'low', priority: 2 }, { id: 'high', priority: 1 }, { id: 'none' }] },
    budget: { total_credits: 5 },
    estimates: { low: 3, high: 3, none: 1 },
  });
  assert.deepEqual(r.fits.map((x) => x.id), ['high', 'none']);
  assert.equal(r.needs_approval[0].id, 'low');
});

test('invalid input throws', () => {
  assert.throws(() => evaluatePlan({ plan: {}, budget: { total_credits: 1 } }), TypeError);
  assert.throws(() => evaluatePlan({ plan: { items: [] }, budget: {} }), TypeError);
});

test('the real creative plan is fully blocked today', () => {
  const plan = JSON.parse(readFileSync(new URL('./creative-plan.json', import.meta.url), 'utf8'));
  assert.equal(plan.items.length, 48);
  const r = evaluatePlan({ plan, budget: { total_credits: 0, available_balance: 0 }, estimates: {} });
  assert.equal(r.blocked.length, 48);
  assert.equal(r.fits.length, 0);
});
