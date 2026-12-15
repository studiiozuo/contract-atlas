import { fail, handle, ok } from "@/lib/api";
import { db } from "@/lib/db";
import { TABLE_NAMES, type Table } from "@/lib/db/tables";
import { RECORD_SCHEMAS, type RecordTable } from "@/lib/schemas";
import { rescore, deleteCompany } from "@/lib/leads";
import { activity } from "@/lib/services";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ table: string; id: string }> };

export async function PATCH(req: Request, { params }: P) {
  return handle(async () => {
    const { table, id } = await params;
    const schema = RECORD_SCHEMAS[table as RecordTable];
    if (!schema) return fail("This table cannot be edited directly", 404);
    const prev = await db.get<Record<string, unknown> & { id: string }>(table as Table, id);
    if (!prev) return fail("Not found", 404);
    const raw = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const parsed = (schema as unknown as { partial: () => typeof schema }).partial().parse(raw) as Record<string, unknown>;
    // only fields the caller actually sent (schema defaults must not overwrite stored values)
    const patch = Object.fromEntries(Object.entries(parsed).filter(([k]) => k in raw));
    const next: Record<string, unknown> & { id: string } = { ...prev, ...patch, id };
    await db.upsert(table as Table, next);
    if (typeof next.companyId === "string" && ["contacts", "funding_events", "buying_signals"].includes(table)) await rescore(next.companyId);
    return ok(next);
  });
}

/** Deletes one record (data deletion). Companies cascade to all related records. */
export async function DELETE(_req: Request, { params }: P) {
  return handle(async () => {
    const { table, id } = await params;
    if (!TABLE_NAMES.includes(table as Table) || table === "system_settings") return fail("Unknown table", 404);
    if (table === "companies") {
      await deleteCompany(id);
      return ok({ deleted: true });
    }
    const prev = await db.get<{ id: string; companyId?: string; reason?: string }>(table as Table, id);
    if (table === "suppression_list" && prev?.reason === "unsubscribed") return fail("Unsubscribe requests are permanent and cannot be removed", 409);
    await db.remove(table as Table, id);
    await activity("security", `Deleted ${table}/${id}`);
    if (prev?.companyId && ["contacts", "funding_events", "buying_signals"].includes(table)) await rescore(prev.companyId);
    return ok({ deleted: true });
  });
}
