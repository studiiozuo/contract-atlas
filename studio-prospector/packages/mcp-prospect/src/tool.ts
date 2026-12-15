import type { z } from "zod";
import type { Ctx } from "./context.js";

export interface ToolDef<S extends z.ZodType = z.ZodType, R = unknown> {
  name: string;
  description: string;
  input: S;
  handler: (input: z.infer<S>, ctx: Ctx) => Promise<R>;
}

export function defineTool<S extends z.ZodType, R>(def: ToolDef<S, R>): ToolDef<S, R> {
  return def;
}

/** An expected, user-facing failure (bad state, missing key, refused URL). Not a crash. */
export class ToolError extends Error {
  constructor(message: string, readonly code = "tool_error") {
    super(message);
  }
}
