import { route, body, actorOf } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db, now } from "@/lib/db";
import type { Channel, StoreConnection } from "@/lib/types";
import { integrationViews } from "@/lib/integrations";
import { ADAPTERS } from "@/lib/channels";
import { setSecret } from "@/lib/secrets";
import { pingAnthropic } from "@/lib/ai/claude";
import { audit, emit } from "@/lib/services/events";

export const GET = route(async () => {
  await requireRole("viewer");
  return { integrations: await integrationViews() };
});

export const POST = route(async (req) => {
  const u = await requireRole("owner");
  const b = await body<{ action: "save" | "test" | "disconnect"; id: string; values?: Record<string, string> }>(req);
  const adapter = ADAPTERS[b.id as Channel];
  if (b.action === "save" || b.action === "disconnect") {
    if (!adapter) throw new HttpError(400, "Credentials for this integration are set as environment variables");
    const allowed = new Set(adapter.secrets.map((s) => s.key));
    const entries = b.action === "disconnect" ? [...allowed].map((k) => [k, ""] as const) : Object.entries(b.values ?? {}).filter(([k, v]) => allowed.has(k) && typeof v === "string" && (v.trim() !== "" ))
    for (const [k, v] of entries) await setSecret(k, v.trim());
    await db.upsert("store_connections", { id: b.id, status: b.action === "disconnect" ? "not_configured" : "configured", detail: b.action === "disconnect" ? "Disconnected" : "Credentials saved — run Test connection", lastTestedAt: undefined } satisfies StoreConnection);
    await audit(actorOf(u), `integration.${b.action}`, undefined, `${b.id}: ${entries.map(([k]) => k).join(", ")}`);
    return { ok: true };
  }
  let res: { ok: boolean; account?: string; detail: string };
  if (b.id === "anthropic") res = await pingAnthropic();
  else if (adapter) {
    try {
      res = (await adapter.configured()) ? await adapter.test() : { ok: false, detail: "Missing required credentials" };
    } catch (e) {
      res = { ok: false, detail: e instanceof Error ? e.message : String(e) };
    }
  } else throw new HttpError(400, "This integration has no automated test");
  await db.upsert("store_connections", { id: b.id, status: res.ok ? "verified" : "error", detail: res.detail, account: res.account, lastTestedAt: now() } satisfies StoreConnection);
  await emit({ type: "integration.tested", level: res.ok ? "success" : "error", message: `${b.id} connection test: ${res.ok ? "OK" : "failed"} — ${res.detail}`, href: "/integrations" });
  return res;
});
