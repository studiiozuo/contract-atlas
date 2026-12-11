#!/usr/bin/env node
// ROH Expedition HQ — external Claude Code worker (Node 20+, no dependencies).
//
// Claims `claude_code` tasks from WordPress (roh-agent-hq REST API), runs each with
// `claude -p --output-format json --system-prompt <agents/<agent>.md> --json-schema <result schema>`,
// and posts the structured result to /complete. Internal tasks are never touched (WordPress runs those).
//
// Env:  ROH_WP_URL (e.g. https://staging.example.com), ROH_WP_USER, ROH_WP_APP_PASSWORD (application password)
// Optional: ROH_CLAUDE_BIN (default "claude"), ROH_WORKER_ID, ROH_WORKER_LEASE_SECONDS (1800),
//           ROH_WORKER_TIMEOUT_SECONDS (1500, must be < lease), ROH_WORKER_MAX_BUDGET_USD (2), ROH_CLAUDE_MODEL
// Flags: --dry-run (list claimable tasks + the command that would run; claims nothing, runs nothing)
//        --max N (tasks per invocation, default 1)   --agent <key> (only this agent)   --loop <seconds>
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : def; };

const DRY = flag('--dry-run');
const MAX = Math.max(1, parseInt(opt('--max', '1'), 10) || 1);
const AGENT = opt('--agent', '');
const LOOP = parseInt(opt('--loop', '0'), 10) || 0;
const CLAUDE = process.env.ROH_CLAUDE_BIN || 'claude';
const LEASE = parseInt(process.env.ROH_WORKER_LEASE_SECONDS || '1800', 10);
const TIMEOUT = parseInt(process.env.ROH_WORKER_TIMEOUT_SECONDS || '1500', 10);
const BUDGET = process.env.ROH_WORKER_MAX_BUDGET_USD || '2';
const WORKER_ID = (process.env.ROH_WORKER_ID || `cc-${hostname()}-${process.pid}`).replace(/[^A-Za-z0-9:_\-.]/g, '').slice(0, 100);

// Mirrors roh_hq_validate_result() in roh-agent-hq/includes/tasks.php.
export const RESULT_SCHEMA = {
  type: 'object',
  required: ['summary', 'outputs', 'citations', 'requires_approval', 'next_tasks'],
  properties: {
    summary: { type: 'string', minLength: 1 },
    outputs: { type: 'array', items: { type: 'object' } },
    citations: { type: 'array', items: { type: 'object' } },
    requires_approval: {
      type: 'array',
      items: {
        type: 'object',
        required: ['type', 'title'],
        properties: {
          type: { enum: ['creative_spend', 'website_publication', 'product_publication', 'supplier_outreach', 'production_expense', 'travel_expense', 'public_statement', 'milestone_transition'] },
          title: { type: 'string', minLength: 1 },
          payload: { type: 'object' },
          amount_minor: { type: 'integer', minimum: 0 },
          currency: { type: 'string' },
        },
      },
    },
    next_tasks: {
      type: 'array',
      items: { type: 'object', required: ['agent_key', 'type'], properties: { agent_key: { type: 'string' }, type: { type: 'string' }, title: { type: 'string' }, input: { type: 'object' } } },
    },
  },
};

/** Minimal local validation (same rules as the server). Returns a list of problems. */
export function validateResult(r) {
  const errs = [];
  if (!r || typeof r !== 'object' || Array.isArray(r)) return ['result must be an object'];
  if (typeof r.summary !== 'string' || !r.summary.trim()) errs.push('summary must be a non-empty string');
  for (const k of ['outputs', 'citations', 'requires_approval', 'next_tasks']) if (!Array.isArray(r[k])) errs.push(`${k} must be an array`);
  if (Array.isArray(r.requires_approval)) r.requires_approval.forEach((a, i) => {
    if (!a || !RESULT_SCHEMA.properties.requires_approval.items.properties.type.enum.includes(a.type) || !a.title) errs.push(`requires_approval[${i}] needs a valid type and title`);
  });
  return errs;
}

/** Strip YAML front matter from an agent definition and return { meta, body }. */
export function readAgent(key) {
  if (!/^[a-z0-9-]+$/.test(key)) throw new Error(`invalid agent key ${key}`);
  const file = join(ROOT, 'agents', `${key}.md`);
  if (!existsSync(file)) throw new Error(`agents/${key}.md not found`);
  const raw = readFileSync(file, 'utf8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  const meta = {};
  if (m) for (const line of m[1].split('\n')) { const i = line.indexOf(':'); if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  return { meta, body: m ? raw.slice(m[0].length) : raw };
}

/** Parse `claude -p --output-format json` stdout into { result, costUsd, tokens }. */
export function parseClaudeOutput(stdout) {
  const data = JSON.parse(stdout);
  if (data.is_error) throw new Error(`claude reported an error: ${String(data.result || data.subtype || 'unknown').slice(0, 500)}`);
  let result = data.structured_output;
  if (!result) {
    const text = String(data.result ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end < start) throw new Error('no JSON object in claude result');
    result = JSON.parse(text.slice(start, end + 1));
  }
  const u = data.usage || {};
  const tokens = (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
  return { result, costUsd: Number(data.total_cost_usd || 0), tokens };
}

function env(name) {
  const v = process.env[name];
  if (!v) { console.error(`Missing env ${name}`); process.exit(2); }
  return v;
}

const BASE = (process.env.ROH_WP_URL || '').replace(/\/+$/, '');
function auth() {
  return 'Basic ' + Buffer.from(`${env('ROH_WP_USER')}:${env('ROH_WP_APP_PASSWORD')}`).toString('base64');
}

async function api(method, path, body) {
  const res = await fetch(`${env('ROH_WP_URL').replace(/\/+$/, '')}/wp-json/roh/v1/admin${path}`, {
    method,
    headers: { Authorization: auth(), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 300) }; }
  if (!res.ok) { const e = new Error(`${method} ${path} → HTTP ${res.status}: ${json.message || json.code || json.raw || ''}`); e.status = res.status; throw e; }
  return json;
}

function buildClaudeArgs(agent, task) {
  const tools = (agent.meta.tools || '').split(',').map((s) => s.trim()).filter(Boolean);
  const a = [
    '-p',
    '--output-format', 'json',
    '--system-prompt', agent.body,
    '--json-schema', JSON.stringify(RESULT_SCHEMA),
    '--max-budget-usd', String(BUDGET),
    // Agents never run code or edit files from a worker run.
    '--disallowedTools', 'Bash,Edit,Write,NotebookEdit',
  ];
  if (tools.length) a.push('--allowedTools', tools.join(','));
  if (process.env.ROH_CLAUDE_MODEL) a.push('--model', process.env.ROH_CLAUDE_MODEL);
  return a;
}

function buildPrompt(task) {
  return [
    `ROH Expedition HQ task #${task.id} for agent "${task.agent_key}".`,
    `Type: ${task.type}`,
    `Title: ${task.title}`,
    'Input (JSON):',
    JSON.stringify(task.input ?? {}, null, 2),
    '',
    'Do the task within your role and hard limits. Anything external (publishing, spending, outreach, booking)',
    'must be returned as a requires_approval entry, never performed. Return ONLY the JSON result object.',
  ].join('\n');
}

function runClaude(argv, prompt) {
  return new Promise((resolve, reject) => {
    const child = spawn(CLAUDE, argv, { stdio: ['pipe', 'pipe', 'pipe'], env: process.env });
    let out = '';
    let err = '';
    const timer = setTimeout(() => { child.kill('SIGTERM'); reject(new Error(`claude timed out after ${TIMEOUT}s`)); }, TIMEOUT * 1000);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => { clearTimeout(timer); reject(e.code === 'ENOENT' ? new Error(`'${CLAUDE}' not found on PATH (set ROH_CLAUDE_BIN)`) : e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 && !out.trim()) reject(new Error(`claude exited ${code}: ${err.slice(-500)}`));
      else resolve({ stdout: out, stderr: err });
    });
    child.stdin.end(prompt);
  });
}

async function processTask(task) {
  const agent = readAgent(task.agent_key);
  const argv = buildClaudeArgs(agent, task);
  if (DRY) {
    const shown = argv.map((x) => (x === agent.body ? `<agents/${task.agent_key}.md body, ${x.length} chars>` : x.startsWith('{') ? '<result schema>' : x));
    console.log(`[dry-run] would claim #${task.id} (${task.agent_key}/${task.type}: ${task.title})`);
    console.log(`[dry-run]   ${CLAUDE} ${shown.join(' ')}  < prompt (${buildPrompt(task).length} chars)`);
    return;
  }
  const claimed = await api('POST', `/tasks/${task.id}/claim`, { worker_id: WORKER_ID, lease_seconds: LEASE });
  console.log(`claimed #${claimed.id} attempt ${claimed.attempts} (${claimed.agent_key}/${claimed.type})`);
  let payload;
  try {
    const { stdout, stderr } = await runClaude(argv, buildPrompt(claimed));
    const { result, costUsd, tokens } = parseClaudeOutput(stdout);
    const problems = validateResult(result);
    if (problems.length) throw new Error(`invalid result: ${problems.join('; ')}`);
    payload = { worker_id: WORKER_ID, result, cost_minor: Math.round(costUsd * 100), tokens, log: stderr.slice(-4000) };
  } catch (e) {
    payload = { worker_id: WORKER_ID, error: String(e.message || e).slice(0, 1900) };
  }
  const done = await api('POST', `/tasks/${claimed.id}/complete`, payload).catch((e) => ({ status: `complete failed: ${e.message}` }));
  console.log(`#${claimed.id} → ${done.status}${payload.error ? ` (error: ${payload.error})` : ''}`);
}

async function once() {
  const q = new URLSearchParams({ executor: 'claude_code', limit: String(MAX) });
  q.append('status[]', 'queued');
  if (AGENT) q.set('agent_key', AGENT);
  const tasks = await api('GET', `/tasks?${q}`);
  if (!tasks.length) { console.log('no queued claude_code tasks'); return; }
  for (const t of tasks.slice(0, MAX)) {
    try { await processTask(t); } catch (e) { console.error(`#${t.id}: ${e.message}`); }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!BASE) { console.error('Set ROH_WP_URL, ROH_WP_USER and ROH_WP_APP_PASSWORD (see integrations/agents/README.md).'); process.exit(2); }
  do {
    try { await once(); } catch (e) { console.error(e.message); if (!LOOP) process.exit(1); }
    if (LOOP) await new Promise((r) => setTimeout(r, LOOP * 1000));
  } while (LOOP);
}
