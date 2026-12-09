import type { AgentId, AgentState } from "@/lib/types";

export const AGENT_META: Record<AgentId, { code: string; name: string; role: string; color: string; desc: string }> = {
  commander: { code: "06", name: "COMMANDER", role: "Central orchestration", color: "#E2E8F0", desc: "Interprets instructions, assigns work, enforces budgets and asks for approval." },
  scout: { code: "01", name: "SCOUT", role: "Geographical discovery", color: "#22C55E", desc: "Runs approved nearby/text searches sector by sector and drops duplicates." },
  atlas: { code: "02", name: "ATLAS", role: "Business categorization", color: "#38BDF8", desc: "Maps Google place types onto the category library and flags ambiguity." },
  hunter: { code: "03", name: "HUNTER", role: "Opportunity identification", color: "#F59E0B", desc: "Finds listings without websites, public contact info and campaign matches." },
  analyst: { code: "04", name: "ANALYST", role: "Business intelligence", color: "#A78BFA", desc: "Explainable scoring, on-demand details and research summaries." },
  archivist: { code: "05", name: "ARCHIVIST", role: "Information management", color: "#22D3EE", desc: "Saved references, notes, task history, duplicates and retention." },
};

export const AGENT_ORDER: AgentId[] = ["commander", "scout", "atlas", "hunter", "analyst", "archivist"];

export const STATE_META: Record<AgentState, { label: string; color: string }> = {
  idle: { label: "Idle", color: "#64748B" },
  searching: { label: "Searching", color: "#22C55E" },
  analyzing: { label: "Analyzing", color: "#38BDF8" },
  waiting_approval: { label: "Waiting for approval", color: "#F59E0B" },
  rate_limited: { label: "Rate limited", color: "#FB923C" },
  completed: { label: "Completed", color: "#22C55E" },
  failed: { label: "Failed", color: "#F87171" },
};
