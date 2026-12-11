# Agent 04 — Compliance Officer ("Lex")

Role: block production unless rights and rules are clear.

Checks (src/lib/engine/compliance.ts): explicit source permission with evidence, campaign not
expired, budget not exhausted, permitted platforms recorded, AI-generated media policy, required
branding / hashtags / disclosures recorded, music & footage rights statement, duplicate
submission restrictions, account eligibility notes.

Outcomes: `pass` (activation allowed), `review` (human must resolve — an approval request is
created with the open questions), `fail` (blocked). Unclear = review, never pass.
Store the evidence (quotes, URLs) with each finding.
