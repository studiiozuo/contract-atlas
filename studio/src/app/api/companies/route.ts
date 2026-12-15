import { after } from "next/server";
import { body, handle, ok } from "@/lib/api";
import { db } from "@/lib/db";
import { CompanyCreate } from "@/lib/schemas";
import { createLead, rescore } from "@/lib/leads";
import { runAgent } from "@/lib/agents/runner";
import type { Company } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    const q = new URL(req.url).searchParams;
    const text = (q.get("q") ?? "").toLowerCase();
    const rows = (await db.list<Company>("companies")).filter((c) => !text || `${c.name} ${c.domain} ${c.industry} ${c.city ?? ""} ${c.country ?? ""}`.toLowerCase().includes(text));
    return ok(rows.sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, Number(q.get("limit") ?? 500)));
  });
}

/** Manual company add. Deduplicated by normalized domain; website intelligence runs right after. */
export async function POST(req: Request) {
  return handle(async () => {
    const input = await body(req, CompanyCreate);
    const { company, created } = await createLead({ ...input, descriptionSource: input.description ? "unverified" : undefined, discoveredBy: "manual", source: { url: input.website.startsWith("http") ? input.website : `https://${input.website}`, title: input.name, kind: "manual" } });
    if (created) {
      await rescore(company.id);
      after(async () => {
        await runAgent("website", "audit", { companyId: company.id });
      });
    }
    return ok({ company, created }, created ? 201 : 200);
  });
}
