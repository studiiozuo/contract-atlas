import { body, fail, handle, ok } from "@/lib/api";
import { db, nowIso } from "@/lib/db";
import { CompanyPatch } from "@/lib/schemas";
import { deleteCompany, loadProfile, rescore } from "@/lib/leads";
import { normalizeDomain } from "@/lib/domain";
import { setStage } from "@/lib/services";
import { haltOutreach } from "@/lib/agents/handlers/sales";
import type { Company } from "@/lib/types";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: P) {
  return handle(async () => {
    const p = await loadProfile((await params).id);
    return p ? ok(p) : fail("Not found", 404);
  });
}

export async function PATCH(req: Request, { params }: P) {
  return handle(async () => {
    const id = (await params).id;
    const c = await db.get<Company>("companies", id);
    if (!c) return fail("Not found", 404);
    const { stage, website, ...patch } = await body(req, CompanyPatch);
    const next: Company = { ...c, ...patch, updatedAt: nowIso() };
    if (patch.description !== undefined) next.descriptionSource = "verified"; // operator-entered
    if (website) {
      const d = normalizeDomain(website);
      if (!d) return fail("Invalid website");
      const clash = (await db.where<Company>("companies", "domain", d)).find((x) => x.id !== id);
      if (clash) return fail(`Another lead already uses ${d}: ${clash.name}`, 409);
      next.website = website.startsWith("http") ? website : `https://${d}`;
      next.domain = d;
    }
    await db.upsert("companies", next);
    if (stage) await setStage(id, stage);
    if (stage === "closed_lost") await haltOutreach(id, "Moved to closed lost");
    await rescore(id);
    return ok(await db.get("companies", id));
  });
}

/** Data deletion: the company and every record linked to it. */
export async function DELETE(_req: Request, { params }: P) {
  return handle(async () => {
    await deleteCompany((await params).id);
    return ok({ deleted: true });
  });
}
