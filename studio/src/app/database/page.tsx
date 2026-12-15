import Link from "next/link";
import { db, supabaseConfigured } from "@/lib/db";
import { TABLE_NAMES, type Table as T } from "@/lib/db/tables";
import { one, type SP } from "@/lib/view";
import { Card, Empty, Notice, PageHeader, Table, td } from "@/components/ui";
import { ActionButton } from "@/components/client";

const HIDDEN = new Set(["system_settings"]);
const DELETABLE_EXCEPT = new Set(["system_settings", "agent_configs"]);

function cell(v: unknown) {
  if (v === undefined || v === null) return "";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.length > 120 ? `${s.slice(0, 117)}…` : s;
}

export default async function DatabasePage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tables = TABLE_NAMES.filter((t) => !HIDDEN.has(t));
  const counts = await Promise.all(tables.map(async (t) => [t, await db.count(t)] as const));
  const t = (tables.includes(one(sp.t) as T) ? one(sp.t) : "companies") as T;
  const q = one(sp.q).toLowerCase();
  const rows = (await db.list<Record<string, unknown> & { id: string }>(t)).filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q));
  const cols = [...new Set(rows.slice(0, 50).flatMap((r) => Object.keys(r)))].slice(0, 9);
  return (
    <>
      <PageHeader title="Database Explorer" sub={<>Browse, search, export and delete records. Storage: <b>{supabaseConfigured() ? "Supabase PostgreSQL" : "local JSON file (.data/studio.json) — configure Supabase for durable storage"}</b>.</>} />
      {!supabaseConfigured() && <Notice tone="amber">Local file storage is fine for development but is lost on serverless redeploys. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY and run the migration in supabase/migrations.</Notice>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[230px_1fr]">
        <Card dense title="Tables">
          <ul className="max-h-[70vh] overflow-y-auto py-1 text-[13px]">
            {counts.map(([name, n]) => (
              <li key={name}>
                <Link href={`?t=${name}`} className={`flex justify-between px-4 py-1.5 ${name === t ? "bg-blue-50 font-medium text-blue-700" : "hover:bg-slate-50"}`}>
                  <span>{name}</span><span className="num text-muted">{n}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <Card dense title={`${t} (${rows.length})`} action={<span className="flex gap-2 text-[12.5px]"><a href={`/api/export/${t}`} className="text-blue-600 hover:underline">CSV</a><a href={`/api/export/${t}?format=json`} className="text-blue-600 hover:underline">JSON</a></span>}>
          <form className="flex gap-2 p-3">
            <input type="hidden" name="t" value={t} />
            <input name="q" defaultValue={q} placeholder={`Search ${t}`} className="min-w-0 flex-1 rounded-lg border border-line px-2.5 py-1.5" />
            <button className="rounded-lg bg-slate-900 px-3 py-1.5 text-[13px] text-white">Search</button>
          </form>
          {rows.length ? (
            <Table head={[...cols, ""]}>
              {rows.slice(0, 100).map((r) => (
                <tr key={r.id} className="align-top">
                  {cols.map((c) => <td key={c} className={`${td} max-w-[220px] break-words text-[12px]`}>{c === "id" && t === "companies" ? <Link href={`/companies/${r.id}`} className="text-blue-600">{cell(r[c])}</Link> : cell(r[c])}</td>)}
                  <td className={td}>{!DELETABLE_EXCEPT.has(t) && <ActionButton url={`/api/records/${t}/${encodeURIComponent(r.id)}`} method="DELETE" tone="danger" confirm={`Delete ${t}/${r.id}${t === "companies" ? " and ALL its related records" : ""}?`} className="!px-2 !py-0.5 !text-[12px]">Delete</ActionButton>}</td>
                </tr>
              ))}
            </Table>
          ) : <div className="p-4"><Empty>No records.</Empty></div>}
          {rows.length > 100 && <p className="px-4 py-2 text-[12px] text-muted">Showing 100 of {rows.length}. Export for the full table.</p>}
        </Card>
      </div>
    </>
  );
}
