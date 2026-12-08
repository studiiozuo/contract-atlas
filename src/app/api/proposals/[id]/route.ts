import { z } from "zod";
import { db } from "@/lib/db";
import { body, fail, handle, ok } from "@/lib/api";
import type { ProposalDoc } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };
export async function GET(_req: Request, { params }: Ctx) {
  const d = await db.get<ProposalDoc>("proposals", (await params).id);
  return d ? ok(d) : fail("Not found", 404);
}
const Patch = z.object({ markdown: z.string().optional(), status: z.enum(["draft", "in_review", "approved"]).optional() });
export async function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    const d = await db.get<ProposalDoc>("proposals", (await params).id);
    if (!d) return fail("Not found", 404);
    const b = await body(req, Patch);
    if (b.markdown !== undefined && b.markdown !== d.versions.at(-1)?.markdown) {
      const flags = (b.markdown.match(/\[\[NEEDED:[^\]]*\]\]/g) ?? []).map((m) => `Placeholder: ${m}`);
      d.versions.push({ version: d.versions.length + 1, createdAt: new Date().toISOString(), author: "founder", markdown: b.markdown, flags });
      d.status = "draft";
    }
    if (b.status) d.status = b.status;
    return ok(await db.upsert("proposals", d));
  });
}
export async function DELETE(_req: Request, { params }: Ctx) {
  await db.remove("proposals", (await params).id);
  return ok({ ok: true });
}
