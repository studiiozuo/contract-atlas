import { body, fail, handle, ok } from "@/lib/api";
import { db, newId, nowIso } from "@/lib/db";
import { TABLE_NAMES, type Table } from "@/lib/db/tables";
import { RECORD_SCHEMAS, type RecordTable } from "@/lib/schemas";
import { rescore } from "@/lib/leads";
import { haltOutreach } from "@/lib/agents/handlers/sales";
import { activity, setStage } from "@/lib/services";
import type { Communication, Company, Contract } from "@/lib/types";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ table: string }> };

const SECRET_TABLES = new Set(["system_settings"]);

export async function GET(req: Request, { params }: P) {
  return handle(async () => {
    const table = (await params).table as Table;
    if (!TABLE_NAMES.includes(table) || SECRET_TABLES.has(table)) return fail("Unknown table", 404);
    const q = new URL(req.url).searchParams;
    const companyId = q.get("companyId");
    const rows = companyId ? await db.where(table, "companyId", companyId) : await db.list(table);
    const limit = Math.min(Number(q.get("limit") ?? 500), 5000);
    return ok({ total: rows.length, rows: rows.slice(0, limit) });
  });
}

export async function POST(req: Request, { params }: P) {
  return handle(async () => {
    const table = (await params).table as RecordTable;
    const schema = RECORD_SCHEMAS[table];
    if (!schema) return fail("This table cannot be written directly", 404);
    const input = (await body(req, schema)) as Record<string, unknown>;
    if (table === "payments" || table === "production_projects") {
      // the client is always the contract's client
      const k = await db.get<Contract>("contracts", String(input.contractId));
      if (!k) return fail("Unknown contract", 400);
      input.companyId = k.companyId;
    }
    if (typeof input.companyId === "string" && !(await db.get<Company>("companies", input.companyId))) return fail("Unknown company", 400);
    const id = table === "suppression_list" ? String(input.value) : newId(`${table.slice(0, 2)}_`);
    const ts = nowIso();
    const doc: Record<string, unknown> = { id, ...input };
    if (["contacts", "funding_events", "portfolio_projects", "follow_ups"].includes(table)) doc.createdAt = ts;
    if (table === "funding_events") doc.createdAt = ts;
    if (table === "buying_signals") Object.assign(doc, { detectedAt: ts, agentId: "manual" });
    if (table === "suppression_list") doc.addedAt = ts;
    if (table === "communication_history") doc.at = ts;
    await db.upsert(table, doc as { id: string });
    // side-effects that keep the CRM consistent
    const companyId = typeof input.companyId === "string" ? input.companyId : undefined;
    if (table === "communication_history" && companyId) {
      const c = doc as unknown as Communication;
      if (c.outcome === "responded" || c.outcome === "declined" || c.outcome === "unsubscribed") {
        const n = await haltOutreach(companyId, `Prospect ${c.outcome}`);
        await activity("crm", `Outreach stopped (${n} items) — prospect ${c.outcome}`, { companyId });
        if (c.outcome === "responded") await setStage(companyId, "responded", { onlyForward: true });
        if (c.outcome === "declined") await setStage(companyId, "closed_lost");
      }
      if (c.outcome === "meeting") await setStage(companyId, "meeting_booked", { onlyForward: true });
    }
    if (table === "suppression_list") {
      const all = await db.list<Company>("companies");
      const v = String(input.value);
      for (const c of all.filter((x) => x.domain === v || v.endsWith(`@${x.domain}`))) await haltOutreach(c.id, "Added to suppression list");
    }
    if (table === "contracts" && companyId) {
      await setStage(companyId, "contract_signed", { onlyForward: true });
      const k = doc as unknown as Contract;
      await activity("revenue", `Contract signed: ${k.title} ($${k.valueUsd.toLocaleString()})`, { companyId });
    }
    if (table === "payments") await activity("revenue", `Payment received: $${Number(input.amountUsd).toLocaleString()}`, { companyId });
    if (table === "production_projects" && companyId) await setStage(companyId, "production_started", { onlyForward: true });
    if (companyId && ["contacts", "funding_events", "buying_signals"].includes(table)) await rescore(companyId);
    return ok(doc, 201);
  });
}
