import { z } from "zod";
import { body, HttpError, param, route } from "@/lib/http";
import { disconnectIntegration, integrationLogs, PROVIDERS, testIntegration } from "@/lib/integrations";

async function key(ctx: unknown) {
  const k = await param(ctx, "key");
  if (!PROVIDERS.some((p) => p.key === k)) throw new HttpError(404, "unknown_provider");
  return k;
}
export const GET = route("viewer", async (_req, s, ctx) => ({ logs: await integrationLogs(s.orgId, await key(ctx)) }));
// Credentials are configured server-side (env/secret manager) — never sent from the browser.
export const POST = route("admin", async (req, s, ctx) => {
  const { action } = await body(req, z.object({ action: z.enum(["test", "disconnect"]) }));
  const k = await key(ctx);
  if (action === "test") return testIntegration(s.orgId, s.userId, k);
  await disconnectIntegration(s.orgId, s.userId, k);
  return { ok: true };
});
