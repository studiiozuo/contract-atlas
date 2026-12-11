// Run: (cd integrations/agents && node --test)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateResult, parseClaudeOutput, readAgent, RESULT_SCHEMA } from './worker.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ok = { summary: 's', outputs: [], citations: [], requires_approval: [], next_tasks: [] };

test('validateResult accepts the minimal schema and rejects bad shapes', () => {
  assert.deepEqual(validateResult(ok), []);
  assert.ok(validateResult({ ...ok, summary: '' }).length);
  assert.ok(validateResult({ ...ok, outputs: 'x' }).length);
  assert.ok(validateResult({ ...ok, requires_approval: [{ type: 'buy_things', title: 't' }] }).length);
  assert.deepEqual(validateResult({ ...ok, requires_approval: [{ type: 'creative_spend', title: 't' }] }), []);
  assert.ok(validateResult(null).length);
});

test('parseClaudeOutput prefers structured_output, falls back to fenced JSON in result', () => {
  const a = parseClaudeOutput(JSON.stringify({ type: 'result', structured_output: ok, total_cost_usd: 0.0123, usage: { input_tokens: 10, output_tokens: 5 } }));
  assert.deepEqual(a.result, ok);
  assert.equal(a.tokens, 15);
  assert.equal(Math.round(a.costUsd * 100), 1);
  const b = parseClaudeOutput(JSON.stringify({ type: 'result', result: 'Here:\n```json\n' + JSON.stringify(ok) + '\n```' }));
  assert.deepEqual(b.result, ok);
  assert.throws(() => parseClaudeOutput(JSON.stringify({ is_error: true, result: 'boom' })));
  assert.throws(() => parseClaudeOutput(JSON.stringify({ result: 'no json here' })));
});

test('every roster agent has an agents/*.md with front matter; readAgent strips it', () => {
  const roster = JSON.parse(readFileSync(join(ROOT, 'wordpress/plugins/roh-agent-hq/data/agents.json'), 'utf8')).agents;
  assert.equal(roster.length, 12);
  const files = readdirSync(join(ROOT, 'agents')).filter((f) => f.endsWith('.md'));
  for (const a of roster) {
    assert.ok(files.includes(`${a.key}.md`), a.key);
    const { meta, body } = readAgent(a.key);
    assert.equal(meta.name, a.key);
    assert.ok(!body.startsWith('---'));
    assert.match(body, /Afghanistan/);
    assert.match(body, /Provisional — pending cultural research review/);
  }
  assert.throws(() => readAgent('../etc/passwd'));
});

test('schema enumerates exactly the contract approval types', () => {
  assert.deepEqual(RESULT_SCHEMA.properties.requires_approval.items.properties.type.enum.sort(),
    ['creative_spend', 'milestone_transition', 'product_publication', 'production_expense', 'public_statement', 'supplier_outreach', 'travel_expense', 'website_publication']);
});
