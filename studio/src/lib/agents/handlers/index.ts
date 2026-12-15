import "server-only";
import type { AgentRun } from "../../types";
import { RESEARCH_HANDLERS } from "./research";
import { SALES_HANDLERS } from "./sales";
import { EXEC_HANDLERS } from "./exec";

export interface AgentContext {
  run: AgentRun;
  log: (level: "info" | "warn" | "error", message: string) => void;
  created: (n?: number) => void;
  batchSize: number;
  shouldStop: () => Promise<boolean>;
}
export type HandlerResult = { summary?: string; awaitingApproval?: boolean } | void;
export type Handler = (input: Record<string, unknown>, ctx: AgentContext) => Promise<HandlerResult>;

export const HANDLERS: Record<string, Record<string, Handler>> = { ...RESEARCH_HANDLERS, ...SALES_HANDLERS, ...EXEC_HANDLERS };
