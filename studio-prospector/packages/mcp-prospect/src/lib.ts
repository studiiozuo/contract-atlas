// In-process API for other workspace packages (the agents call save_score directly through this).
export { callTool, toolList, TOOLS, type ToolResult } from "./registry.js";
export { defaultCtx, type Ctx } from "./context.js";
