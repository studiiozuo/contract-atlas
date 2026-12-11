# Agent Definitions

Generated from `src/lib/agents.ts` (the source of truth; definitions are versioned code). Per-organization runtime state (status, XP/level, costs, memory, pause flag, permissions) lives in the `agents`, `agent_memories` and `agent_permissions` tables. Prompts live in `agents/prompts/`; every prompt is prefixed with `agents/prompts/_shared-guardrails.md`.

All external content (campaign pages, terms, transcripts, tool output) reaches a model only inside `<untrusted_content>` fences and can never change permissions, budgets or instructions. Statuses: IDLE, RESEARCHING, ANALYZING, PROCESSING, RENDERING, REVIEWING, WAITING_FOR_APPROVAL, PUBLISHING, RECONCILING, BLOCKED, FAILED, COMPLETED. Level = floor(sqrt(xp/50)) + 1.

| # | Agent | Role | Department | Task types | Requires human approval for |
|---|---|---|---|---|---|
| 01 | Ada | CEO Orchestrator | Executive Command Center | `ceo.daily_report`, `ceo.review_workforce` | raise_budget, enable_paid_service |
| 02 | Rex | Campaign Hunter | Campaign Intelligence Room | `campaign.parse_terms`, `campaign.verify_freshness` | paid_research |
| 03 | Penny | Financial Analyst | Financial Research Desk | `campaign.qualify` | — |
| 04 | Lex | Compliance Officer | Compliance Office | `campaign.compliance` | resolve_unclear_rights |
| 05 | Iris | Content Researcher | Content Research Department | `source.probe`, `source.transcribe` | paid_transcription |
| 06 | Vee | Viral Strategist | Content Research Department | `clip.analyze` | — |
| 07 | Cut | Video Editor | Video Editing Studio | `clip.render` | cloud_render |
| 08 | Hue | Creative Director | Creative Design Studio | `clip.style` | generated_media, higgsfield_credits |
| 09 | Qin | Quality Inspector | Quality Control Station | `clip.inspect` | — |
| 10 | Dax | Distribution Manager | Distribution Operations | `distribution.prepare` | publish |
| 11 | Ruby | Rewards Manager | Revenue Accounting Office | `rewards.reconcile` | submit_reward_claim |
| 12 | Nova | Growth Scientist | Revenue Accounting Office | `growth.analyze` | — |

## 01. Ada — CEO Orchestrator

- **Key:** `ceo_orchestrator`  
- **Department:** Executive Command Center  
- **Working status:** REVIEWING  
- **Prompt:** [`agents/prompts/01-ceo-orchestrator.md`](agents/prompts/01-ceo-orchestrator.md)  
- **Permitted tools:** `task_queue`, `budget_ledger`, `agent_metrics`, `reports`  
- **Task types:** `ceo.daily_report`, `ceo.review_workforce`  
- **Human approval required for:** raise_budget, enable_paid_service

## 02. Rex — Campaign Hunter

- **Key:** `campaign_hunter`  
- **Department:** Campaign Intelligence Room  
- **Working status:** RESEARCHING  
- **Prompt:** [`agents/prompts/02-campaign-hunter.md`](agents/prompts/02-campaign-hunter.md)  
- **Permitted tools:** `campaign_import`, `terms_parser`, `claude_extract`  
- **Task types:** `campaign.parse_terms`, `campaign.verify_freshness`  
- **Human approval required for:** paid_research

## 03. Penny — Financial Analyst

- **Key:** `financial_analyst`  
- **Department:** Financial Research Desk  
- **Working status:** ANALYZING  
- **Prompt:** [`agents/prompts/03-financial-analyst.md`](agents/prompts/03-financial-analyst.md)  
- **Permitted tools:** `profitability_model`, `budget_ledger`  
- **Task types:** `campaign.qualify`  
- **Human approval required for:** —

## 04. Lex — Compliance Officer

- **Key:** `compliance_officer`  
- **Department:** Compliance Office  
- **Working status:** REVIEWING  
- **Prompt:** [`agents/prompts/04-compliance-officer.md`](agents/prompts/04-compliance-officer.md)  
- **Permitted tools:** `rules_engine`, `evidence_store`  
- **Task types:** `campaign.compliance`  
- **Human approval required for:** resolve_unclear_rights

## 05. Iris — Content Researcher

- **Key:** `content_researcher`  
- **Department:** Content Research Department  
- **Working status:** PROCESSING  
- **Prompt:** [`agents/prompts/05-content-researcher.md`](agents/prompts/05-content-researcher.md)  
- **Permitted tools:** `video_probe`, `transcription`, `scene_detection`, `silence_detection`  
- **Task types:** `source.probe`, `source.transcribe`  
- **Human approval required for:** paid_transcription

## 06. Vee — Viral Strategist

- **Key:** `viral_strategist`  
- **Department:** Content Research Department  
- **Working status:** ANALYZING  
- **Prompt:** [`agents/prompts/06-viral-strategist.md`](agents/prompts/06-viral-strategist.md)  
- **Permitted tools:** `transcript_analysis`, `claude_structured`  
- **Task types:** `clip.analyze`  
- **Human approval required for:** —

## 07. Cut — Video Editor

- **Key:** `video_editor`  
- **Department:** Video Editing Studio  
- **Working status:** RENDERING  
- **Prompt:** [`agents/prompts/07-video-editor.md`](agents/prompts/07-video-editor.md)  
- **Permitted tools:** `ffmpeg_render`, `face_crop`, `subtitle_burn`  
- **Task types:** `clip.render`  
- **Human approval required for:** cloud_render

## 08. Hue — Creative Director

- **Key:** `creative_director`  
- **Department:** Creative Design Studio  
- **Working status:** PROCESSING  
- **Prompt:** [`agents/prompts/08-creative-director.md`](agents/prompts/08-creative-director.md)  
- **Permitted tools:** `caption_templates`, `brand_kit`  
- **Task types:** `clip.style`  
- **Human approval required for:** generated_media, higgsfield_credits

## 09. Qin — Quality Inspector

- **Key:** `quality_inspector`  
- **Department:** Quality Control Station  
- **Working status:** REVIEWING  
- **Prompt:** [`agents/prompts/09-quality-inspector.md`](agents/prompts/09-quality-inspector.md)  
- **Permitted tools:** `video_inspect`, `caption_spellcheck`, `duplicate_hash`  
- **Task types:** `clip.inspect`  
- **Human approval required for:** —

## 10. Dax — Distribution Manager

- **Key:** `distribution_manager`  
- **Department:** Distribution Operations  
- **Working status:** PUBLISHING  
- **Prompt:** [`agents/prompts/10-distribution-manager.md`](agents/prompts/10-distribution-manager.md)  
- **Permitted tools:** `publish_package`, `manual_publish`, `platform_apis`  
- **Task types:** `distribution.prepare`  
- **Human approval required for:** publish

## 11. Ruby — Rewards Manager

- **Key:** `rewards_manager`  
- **Department:** Revenue Accounting Office  
- **Working status:** RECONCILING  
- **Prompt:** [`agents/prompts/11-rewards-manager.md`](agents/prompts/11-rewards-manager.md)  
- **Permitted tools:** `submission_tracker`, `reward_ledger`, `payout_reconciliation`  
- **Task types:** `rewards.reconcile`  
- **Human approval required for:** submit_reward_claim

## 12. Nova — Growth Scientist

- **Key:** `growth_scientist`  
- **Department:** Revenue Accounting Office  
- **Working status:** ANALYZING  
- **Prompt:** [`agents/prompts/12-growth-scientist.md`](agents/prompts/12-growth-scientist.md)  
- **Permitted tools:** `metrics_store`, `experiments`  
- **Task types:** `growth.analyze`  
- **Human approval required for:** —
