import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import type { Opportunity, ProposalDoc } from "@/lib/types";
import { markdownToDocx, complianceXlsx } from "@/lib/export";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const d = await db.get<ProposalDoc>("proposals", (await params).id);
  if (!d) return fail("Not found", 404);
  const u = new URL(req.url);
  const format = u.searchParams.get("format") ?? "md";
  const vParam = Number(u.searchParams.get("version"));
  const v = d.versions.find((x) => x.version === vParam) ?? d.versions.at(-1)!;
  const base = d.title.replace(/[^a-z0-9]+/gi, "-").slice(0, 60);
  if (format === "md")
    return new Response(v.markdown, { headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${base}-v${v.version}.md"` } });
  if (format === "docx") {
    const buf = await markdownToDocx(d.title, v.markdown);
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": `attachment; filename="${base}-v${v.version}.docx"` } });
  }
  if (format === "xlsx") {
    const opp = await db.get<Opportunity>("opportunities", d.opportunityId);
    if (!opp) return fail("Opportunity not found", 404);
    const buf = await complianceXlsx(opp);
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${base}-compliance.xlsx"` } });
  }
  return fail("format must be md, docx or xlsx (PDF: use the print view)");
}
