import "server-only";
// MCP integration interface for authorized external tools (e.g. Higgsfield creative generation).
// Agents never call external tools directly: every call passes the agent's approved tool registry and the
// operating-mode policy. Transports are adapters to be configured per deployment (PW_MCP_SERVERS).
import { agentMayUseTool, decideExternalAction } from "./policy";
import type { Agent, SystemSettings } from "./types";

export interface McpServerConfig { id: string; url: string; tools: string[] }
export interface McpToolCall { tool: string; args: Record<string, unknown> }
export interface McpTransport { call(server: McpServerConfig, call: McpToolCall): Promise<{ content: string; costUsd?: number }> }

/** Parse PW_MCP_SERVERS = JSON array of {id,url,tools}. Credentials stay in the transport's env, never in prompts. */
export function mcpServers(): McpServerConfig[] {
  try { return JSON.parse(process.env.PW_MCP_SERVERS ?? "[]"); } catch { return []; }
}

export type GatewayResult = { status: "executed"; content: string; costUsd: number } | { status: "approval_required"; reason: string } | { status: "denied"; reason: string };

/** Policy-checked tool invocation. External tools require approval unless an authorized scope permits automation. */
export async function invokeTool(agent: Agent, call: McpToolCall, settings: SystemSettings, transport?: McpTransport): Promise<GatewayResult> {
  const perm = agentMayUseTool(agent, call.tool);
  if (!perm.ok) return { status: "denied", reason: `${agent.id} is not approved to use ${call.tool}` };
  const server = mcpServers().find((s) => s.tools.includes(call.tool));
  if (!server || !transport) return { status: "denied", reason: `No configured MCP server provides ${call.tool}` };
  if (perm.external) {
    const d = decideExternalAction(call.tool === "higgsfield.generate" ? "purchase" : "deploy_customer", { mode: settings.mode, globalPause: settings.globalPause, automationScopes: settings.automationScopes, integrationSupports: true });
    if (!d.allowed) return { status: "denied", reason: d.reason };
    if (d.requiresApproval) return { status: "approval_required", reason: d.reason };
  }
  const r = await transport.call(server, call);
  return { status: "executed", content: r.content, costUsd: r.costUsd ?? 0 };
}
