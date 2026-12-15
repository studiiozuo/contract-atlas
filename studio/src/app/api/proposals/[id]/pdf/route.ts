import { db } from "@/lib/db";
import { proposalPdf } from "@/lib/pdf";
import { getSettings } from "@/lib/services";
import type { Company, Proposal } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const p = await db.get<Proposal>("proposals", (await params).id);
  if (!p) return new Response("Not found", { status: 404 });
  const company = await db.get<Company>("companies", p.companyId);
  if (!company) return new Response("Company not found", { status: 404 });
  const bytes = await proposalPdf(p, company, await getSettings());
  return new Response(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="proposal-${company.domain}-${p.id}.pdf"` },
  });
}
