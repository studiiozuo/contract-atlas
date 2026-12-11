import { OFFICE_LEVELS } from "@/lib/engine/progression";
export type DepartmentKey =
  | "executive"
  | "campaign_intel"
  | "finance"
  | "compliance"
  | "research"
  | "editing"
  | "creative"
  | "quality"
  | "distribution"
  | "accounting";

export type AgentStatus =
  | "IDLE"
  | "RESEARCHING"
  | "ANALYZING"
  | "PROCESSING"
  | "RENDERING"
  | "REVIEWING"
  | "WAITING_FOR_APPROVAL"
  | "PUBLISHING"
  | "RECONCILING"
  | "BLOCKED"
  | "FAILED"
  | "COMPLETED";

export interface OfficeAgent {
  key: string;
  name: string;
  role: string;
  department: DepartmentKey;
  status: AgentStatus;
  paused: boolean;
  level: number;
  avatar: { skin: string; hair: string; shirt: string; accent: string };
  currentTask: string | null;
}

export interface VirtualOfficeProps {
  agents: OfficeAgent[];
  /** 1..7 */
  officeLevel: number;
  officeName: string;
  demoMode: boolean;
  /** true right after a verified milestone */
  celebrate?: boolean;
  onSelectAgent: (key: string) => void;
  selectedKey?: string | null;
}

/** Display order = room order in the office grid (5 columns x 2 rows). */
export const DEPARTMENT_ORDER: readonly DepartmentKey[] = [
  "executive",
  "campaign_intel",
  "finance",
  "compliance",
  "research",
  "editing",
  "creative",
  "quality",
  "distribution",
  "accounting",
];

export const DEPARTMENT_NAMES: Record<DepartmentKey, string> = {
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
};

// Single source of truth: the progression table (cosmetic levels driven only by received payouts).
export const OFFICE_LEVEL_NAMES: Record<number, string> = Object.fromEntries(OFFICE_LEVELS.map((l) => [l.level, l.name]));

export const STATUS_LABELS: Record<AgentStatus, string> = {
  IDLE: "Idle",
  RESEARCHING: "Researching",
  ANALYZING: "Analyzing",
  PROCESSING: "Processing",
  RENDERING: "Rendering",
  REVIEWING: "Reviewing",
  WAITING_FOR_APPROVAL: "Waiting for approval",
  PUBLISHING: "Publishing",
  RECONCILING: "Reconciling",
  BLOCKED: "Blocked",
  FAILED: "Failed",
  COMPLETED: "Completed",
};

export function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.min(7, Math.max(1, Math.round(level)));
}

export function isWorkingStatus(status: AgentStatus): boolean {
  return status !== "IDLE" && status !== "COMPLETED";
}
