import { db } from "@/lib/db";
import { TABLE_NAMES, type Table } from "@/lib/db/tables";

export const dynamic = "force-dynamic";

function csvCell(v: unknown) {
  const s = v === undefined || v === null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  // neutralise spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export async function GET(req: Request, { params }: { params: Promise<{ table: string }> }) {
  const table = (await params).table as Table;
  if (!TABLE_NAMES.includes(table) || table === "system_settings") return new Response("Not found", { status: 404 });
  const rows = await db.list<Record<string, unknown> & { id: string }>(table);
  const format = new URL(req.url).searchParams.get("format") ?? "csv";
  if (format === "json") return new Response(JSON.stringify(rows, null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${table}.json"` } });
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n");
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${table}.csv"` } });
}
