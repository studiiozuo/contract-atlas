import { loadProfile } from "@/lib/leads";
import { companyReportMarkdown } from "@/lib/report";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const p = await loadProfile((await params).id);
  if (!p) return new Response("Not found", { status: 404 });
  const md = await companyReportMarkdown(p);
  return new Response(md, { headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${p.company.domain}-intelligence.md"` } });
}
