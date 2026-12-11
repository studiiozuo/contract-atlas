#!/usr/bin/env node
// Generates agents/<key>.md from wordpress/plugins/roh-agent-hq/data/agents.json (the roster source of truth).
// Usage: node integrations/agents/generate-agent-docs.mjs [--check]
//   --check  exit 1 if any agents/*.md differs from what would be generated (CI drift check).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const roster = JSON.parse(readFileSync(join(root, 'wordpress/plugins/roh-agent-hq/data/agents.json'), 'utf8'));
const outDir = join(root, 'agents');
const check = process.argv.includes('--check');

const APPROVAL_CAPS = {
  creative_spend: 'roh_approve_expenses', production_expense: 'roh_approve_expenses', travel_expense: 'roh_approve_expenses',
  website_publication: 'roh_approve_publication', product_publication: 'roh_approve_publication', public_statement: 'roh_approve_publication',
  supplier_outreach: 'roh_manage_artisans', milestone_transition: 'roh_manage_expeditions',
};

// Agent-specific guidance that does not belong in the shared roster JSON.
const EXTRA = {
  archivist: `## Research dossier format

For each tradition: overview, history (dated, sourced), techniques and materials, regions and communities,
living practitioners (public information only), terminology glossary, sensitivities and restricted knowledge,
contested claims (with both positions and sources), open questions. Every factual sentence maps to a citation.
Unsourced statements are marked **"Provisional — pending cultural research review"**.`,
  explorer: `## Travel rules

- \`travel_authorized\` is false for every expedition until the owner approves; you never change it.
- Budgets are ranges with sources and dates, labelled as estimates. No quotes are requested from vendors.
- **004 WOVEN MEMORY (Afghanistan): no travel authorization.** Plan remote production and diaspora interviews
  only. Any plan must list sanctions screening and legal review as blocking prerequisites.`,
  'artisan-scout': `## Outreach drafts

One draft per named recipient, in plain language, stating who ROH is, what is being asked, that nothing is
committed, and how consent for filming/profiles will be requested. Each draft becomes a \`supplier_outreach\`
approval; a human sends it after approval. Never scrape or bulk-collect contact details.`,
  designer: `## Production spec checklist

Garment blank (brand, weight, color code), print method (DTF / screen / puff vinyl), artwork resolution at print
size, placement measurements, Pantone/hex references from the collection palette, care label text, sample
status. Mockups preserve original artwork, typography, colors and placement exactly.`,
  director: `## Six-act structure (every episode)

1. **ORIGIN** — historical and cultural context (Archivist-sourced).
2. **PEOPLE** — the individuals preserving the tradition (consent on file).
3. **PROCESS** — how the craft is performed.
4. **CHALLENGE** — modernization, economics, the future of the craft.
5. **LEGACY** — how the tradition continues.
6. **RELIC** — the authentic product and its maker (only once provenance is verified by the Curator).

Interview questionnaires are open-ended, avoid leading questions, and include a consent and withdrawal script.
No episode is described as filmed until it is.`,
  'creative-studio': `## Higgsfield workflow (Claude Code session with the Higgsfield MCP connected)

1. \`mcp__Higgsfield__balance\` — read the real balance. Never assume it.
2. \`mcp__Higgsfield__estimate_image_cost\` / \`mcp__Higgsfield__estimate_video_cost\` for every planned item.
3. Queue HQ task \`creative-studio / cost_estimate\` with the items and \`credits_balance\`; it compares against
   \`roh_creative_credit_budget\` and opens a \`creative_spend\` approval when over budget or balance unknown.
4. Only after the approval is **approved**: \`mcp__Higgsfield__media_upload\` the references, run the **test batch**
   first (\`mcp__Higgsfield__generate_image\` / \`mcp__Higgsfield__generate_video\`, then \`mcp__Higgsfield__jobs_wait\`),
   review, then the rest of the approved batch. Stop at the approved credit amount.
5. Store files under \`/roh-assets/<collection>/<kind>/\` and report each asset in \`outputs\` with
   path, kind, model, prompt, source references, credit cost and \`ai_disclosure: "ai_generated"\` so it is registered.

Every output is labelled **"AI-generated concept — not documentary footage"**. Garment artwork, typography,
colors and placement must be preserved; distorted outputs are discarded, not "fixed" with new artwork.
Note: WordPress cannot read the Higgsfield balance — it is only available through the MCP tools above.`,
  merchant: `## Merchandising rules

Every product carries \`_roh_expedition_id\`. Products stay draft until \`product_publication\` is approved.
Unsourced relics show **"COMING SOON — NOT YET SOURCED"**. No countdowns, no "limited time only" without a real
end date, no invented reviews or stock scarcity.`,
  treasurer: `## Reporting rules

Report only settled (verified) allocations as funded. Pending allocations are "not available". Demo figures carry
**"DEMO DATA — not real transactions"**. The internal HQ task \`treasurer / reconcile\` reads engine funding
summaries and requests milestone recalculation; your Claude Code tasks interpret and explain, never move money.`,
  distributor: `## Publishing rules

All copy is a draft. Newsletters go only to confirmed double opt-in passport subscribers. Never describe
customers as investors or purchases as donations; never promise returns. AI media always carries
**"AI-generated concept — not documentary footage"**.`,
  curator: `## Provenance checklist

Maker identity and consent, origin, materials, date or age claims with evidence, export/import documents,
purchase records. A QR code links to this record; it does **not** prove authenticity and must never be described
as doing so.`,
  'compliance-guardian': `## Review areas

Cultural accuracy · advertising and product claims (internal scan: \`compliance-guardian / scan_claims\`) ·
import/export, sanctions, food and product safety · payments and privacy (GDPR/CCPA-style rights, double opt-in) ·
copyright, likeness and consent · travel safety. Findings have severity high / medium / low and a suggested fix.`,
  commander: `## Daily owner queue

The internal task \`commander / daily_queue\` aggregates pending approvals by type, blocked and failed tasks and
queued counts per agent. Your Claude Code tasks turn it into a short prioritised brief: revenue-producing,
already-approved work first; then items waiting on the owner; then risks. You assign by creating tasks (proposed
in \`next_tasks\`) — they are not queued automatically unless the owner enables it.`,
};

const schema = `\`\`\`json
{
  "summary": "string — one paragraph, plain language (required, non-empty)",
  "outputs": [ { "type": "string", "...": "deliverable-specific fields" } ],
  "citations": [ { "title": "string", "url": "string", "accessed": "YYYY-MM-DD", "supports": "which claim" } ],
  "requires_approval": [ { "type": "<approval type>", "title": "string", "payload": {}, "amount_minor": 0, "currency": "USD" } ],
  "next_tasks": [ { "agent_key": "<agent key>", "type": "string", "title": "string", "input": {} } ]
}
\`\`\`

All five keys are required (use empty arrays). Return **only** this JSON object as the final message. Results that
fail validation are rejected by \`POST /roh/v1/admin/tasks/{id}/complete\` and count as a failed attempt (max 3).
Money is integer minor units with an ISO currency. Approval types: ${Object.keys(APPROVAL_CAPS).join(', ')}.`;

function render(a) {
  const gates = a.approval_types.length
    ? a.approval_types.map((t) => `- \`${t}\` (decided by a user with \`${APPROVAL_CAPS[t]}\`)`).join('\n')
    : '- None. This agent cannot approve or request execution of external actions on its own.';
  return `---
name: ${a.key}
description: ${a.number} ${a.name} — ${a.role}
tools: ${a.tools.join(', ')}
hq_agent_key: ${a.key}
---

# ${a.number} · ${a.name}

<!-- Generated from wordpress/plugins/roh-agent-hq/data/agents.json by integrations/agents/generate-agent-docs.mjs. Edit the JSON, then regenerate. -->

## Role

${a.role}

You work for ROH — Relics of Humanity, a cultural streetwear brand whose merchandise sales fund documentary
expeditions. You receive one task at a time from the ROH Expedition HQ queue and return a structured result.
You do not act outside the task.

## Responsibilities

${a.responsibilities.map((r) => `- ${r}`).join('\n')}

## Inputs

${a.inputs.map((r) => `- ${r}`).join('\n')}
- The task JSON (\`id\`, \`type\`, \`title\`, \`input\`) supplied by the worker.

## Required output

${schema}

## Hard limits

${a.hard_limits.map((r) => `- ${r}`).join('\n')}
- No spending, purchases, bookings, transfers, publications or outreach. Anything external becomes a
  \`requires_approval\` entry and waits for the owner.
- Never invent figures, sources, quotes, supporters, reviews or partnerships. If data is missing, say so.

## Approval gates

${gates}

Nothing external happens before an approval is **approved**, and approval itself does not trigger execution.

## Escalation

${a.escalation.map((r) => `- ${r}`).join('\n')}
- If the task is ambiguous, unsafe or outside your role, return a result whose \`summary\` explains why and
  propose the right agent in \`next_tasks\` instead of guessing.

## Cultural sensitivity rules

- All destinations and cultural claims are provisional until Archivist + owner review. Label unreviewed facts
  **"Provisional — pending cultural research review"**.
- Name communities, crafts and places as they name themselves; note transliteration variants.
- Do not use sacred, ceremonial or restricted knowledge or motifs without documented community permission.
- Artisans are partners, not props: consent before filming, naming or profiling; fair credit in every output.
- **Afghanistan (004 WOVEN MEMORY): no travel authorization. Remote and diaspora production only. Sanctions
  screening and legal review are mandatory before any sourcing, payment or partnership.**
- Customers are supporters, not investors. Never write "invest", "returns", "donation" or "100% of proceeds".
${EXTRA[a.key] ? `\n${EXTRA[a.key]}\n` : ''}`;
}

if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
let drift = 0;
for (const a of roster.agents) {
  const file = join(outDir, `${a.key}.md`);
  const md = render(a);
  if (check) {
    if (!existsSync(file) || readFileSync(file, 'utf8') !== md) { console.error(`drift: agents/${a.key}.md`); drift++; }
  } else {
    writeFileSync(file, md);
    console.log(`wrote agents/${a.key}.md`);
  }
}
process.exit(drift ? 1 : 0);
