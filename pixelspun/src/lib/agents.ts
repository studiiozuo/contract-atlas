// The twelve agents. Definitions are code (versioned, reviewable); per-organization state
// (status, XP, costs, pause flag, memory) lives in the `agents` / `agent_memories` tables.
import type { AgentStatus } from "./db/types";

export interface AgentDef {
  key: string;
  number: string;
  name: string;
  role: string;
  department: DepartmentKey;
  /** pixel avatar: [skin, hair, shirt, accent] */
  avatar: { skin: string; hair: string; shirt: string; accent: string };
  prompt: string; // agents/prompts/<file>
  tools: string[];
  requiresApprovalFor: string[];
  taskTypes: string[];
  workingStatus: AgentStatus;
}

export const DEPARTMENTS = {
  executive: "Executive Command Center",
  campaign_intel: "Campaign Intelligence Room",
  finance: "Financial Research Desk",
  compliance: "Compliance Office",
  research: "Content Research Department",
  editing: "Video Editing Studio",
  creative: "Creative Design Studio",
  quality: "Quality Control Station",
  distribution: "Distribution Operations",
  accounting: "Revenue Accounting Office",
} as const;
export type DepartmentKey = keyof typeof DEPARTMENTS;

export const AGENTS: AgentDef[] = [
  { key: "ceo_orchestrator", number: "01", name: "Ada", role: "CEO Orchestrator", department: "executive",
    avatar: { skin: "#F1C27D", hair: "#1F2937", shirt: "#39F5AC", accent: "#FBBF24" }, prompt: "01-ceo-orchestrator.md",
    tools: ["task_queue", "budget_ledger", "agent_metrics", "reports"], requiresApprovalFor: ["raise_budget", "enable_paid_service"],
    taskTypes: ["ceo.daily_report", "ceo.review_workforce"], workingStatus: "REVIEWING" },
  { key: "campaign_hunter", number: "02", name: "Rex", role: "Campaign Hunter", department: "campaign_intel",
    avatar: { skin: "#C68642", hair: "#7C2D12", shirt: "#38BDF8", accent: "#F4F7FA" }, prompt: "02-campaign-hunter.md",
    tools: ["campaign_import", "terms_parser", "claude_extract"], requiresApprovalFor: ["paid_research"],
    taskTypes: ["campaign.parse_terms", "campaign.verify_freshness"], workingStatus: "RESEARCHING" },
  { key: "financial_analyst", number: "03", name: "Penny", role: "Financial Analyst", department: "finance",
    avatar: { skin: "#FFDBAC", hair: "#A16207", shirt: "#FBBF24", accent: "#111A2B" }, prompt: "03-financial-analyst.md",
    tools: ["profitability_model", "budget_ledger"], requiresApprovalFor: [],
    taskTypes: ["campaign.qualify"], workingStatus: "ANALYZING" },
  { key: "compliance_officer", number: "04", name: "Lex", role: "Compliance Officer", department: "compliance",
    avatar: { skin: "#8D5524", hair: "#0F172A", shirt: "#F87171", accent: "#F4F7FA" }, prompt: "04-compliance-officer.md",
    tools: ["rules_engine", "evidence_store"], requiresApprovalFor: ["resolve_unclear_rights"],
    taskTypes: ["campaign.compliance"], workingStatus: "REVIEWING" },
  { key: "content_researcher", number: "05", name: "Iris", role: "Content Researcher", department: "research",
    avatar: { skin: "#E0AC69", hair: "#312E81", shirt: "#818CF8", accent: "#39F5AC" }, prompt: "05-content-researcher.md",
    tools: ["video_probe", "transcription", "scene_detection", "silence_detection"], requiresApprovalFor: ["paid_transcription"],
    taskTypes: ["source.probe", "source.transcribe"], workingStatus: "PROCESSING" },
  { key: "viral_strategist", number: "06", name: "Vee", role: "Viral Strategist", department: "research",
    avatar: { skin: "#F1C27D", hair: "#BE185D", shirt: "#F472B6", accent: "#38BDF8" }, prompt: "06-viral-strategist.md",
    tools: ["transcript_analysis", "claude_structured"], requiresApprovalFor: [],
    taskTypes: ["clip.analyze"], workingStatus: "ANALYZING" },
  { key: "video_editor", number: "07", name: "Cut", role: "Video Editor", department: "editing",
    avatar: { skin: "#C68642", hair: "#111827", shirt: "#22D3EE", accent: "#F87171" }, prompt: "07-video-editor.md",
    tools: ["ffmpeg_render", "face_crop", "subtitle_burn"], requiresApprovalFor: ["cloud_render"],
    taskTypes: ["clip.render"], workingStatus: "RENDERING" },
  { key: "creative_director", number: "08", name: "Hue", role: "Creative Director", department: "creative",
    avatar: { skin: "#FFDBAC", hair: "#6D28D9", shirt: "#A78BFA", accent: "#FBBF24" }, prompt: "08-creative-director.md",
    tools: ["caption_templates", "brand_kit"], requiresApprovalFor: ["generated_media", "higgsfield_credits"],
    taskTypes: ["clip.style"], workingStatus: "PROCESSING" },
  { key: "quality_inspector", number: "09", name: "Qin", role: "Quality Inspector", department: "quality",
    avatar: { skin: "#E0AC69", hair: "#374151", shirt: "#4ADE80", accent: "#080D17" }, prompt: "09-quality-inspector.md",
    tools: ["video_inspect", "caption_spellcheck", "duplicate_hash"], requiresApprovalFor: [],
    taskTypes: ["clip.inspect"], workingStatus: "REVIEWING" },
  { key: "distribution_manager", number: "10", name: "Dax", role: "Distribution Manager", department: "distribution",
    avatar: { skin: "#8D5524", hair: "#B45309", shirt: "#FB923C", accent: "#F4F7FA" }, prompt: "10-distribution-manager.md",
    tools: ["publish_package", "manual_publish", "platform_apis"], requiresApprovalFor: ["publish"],
    taskTypes: ["distribution.prepare"], workingStatus: "PUBLISHING" },
  { key: "rewards_manager", number: "11", name: "Ruby", role: "Rewards Manager", department: "accounting",
    avatar: { skin: "#F1C27D", hair: "#991B1B", shirt: "#E11D48", accent: "#39F5AC" }, prompt: "11-rewards-manager.md",
    tools: ["submission_tracker", "reward_ledger", "payout_reconciliation"], requiresApprovalFor: ["submit_reward_claim"],
    taskTypes: ["rewards.reconcile"], workingStatus: "RECONCILING" },
  { key: "growth_scientist", number: "12", name: "Nova", role: "Growth Scientist", department: "accounting",
    avatar: { skin: "#FFDBAC", hair: "#0E7490", shirt: "#2DD4BF", accent: "#F4F7FA" }, prompt: "12-growth-scientist.md",
    tools: ["metrics_store", "experiments"], requiresApprovalFor: [],
    taskTypes: ["growth.analyze"], workingStatus: "ANALYZING" },
];

export const AGENT_BY_KEY = Object.fromEntries(AGENTS.map((a) => [a.key, a])) as Record<string, AgentDef>;

export function agentForTaskType(taskType: string): AgentDef {
  const a = AGENTS.find((x) => x.taskTypes.includes(taskType));
  if (!a) throw new Error(`No agent handles task type ${taskType}`);
  return a;
}

/** XP → level: level n needs 50·(n-1)² XP. */
export function levelForXp(xp: number) {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
}
