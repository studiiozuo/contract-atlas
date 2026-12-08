import "server-only";
import type { Handler } from "./context";
import { scoutHandlers } from "./handlers/scouts";
import { intelHandlers } from "./handlers/intel";
import { analysisHandlers } from "./handlers/analysis";

export type { AgentContext } from "./context";

export const HANDLERS: Record<string, Record<string, Handler>> = {
  ...scoutHandlers,
  ...intelHandlers,
  ...analysisHandlers,
};
