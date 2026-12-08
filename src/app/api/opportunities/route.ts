import { z } from "zod";
import { db, newId } from "@/lib/db";
import { body, handle, ok } from "@/lib/api";
import { listScored } from "@/lib/services";
import { toRow } from "@/lib/rows";
import { defaultFinancialInputs } from "@/lib/engine/financial";
import { screenRestricted } from "@/lib/sources/restricted";
import type { Opportunity } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    const u = new URL(req.url);
    const type = u.searchParams.get("buyerType");
    const rows = (await listScored((o) => !type || o.buyerType === type)).map(toRow);
    return ok(rows);
  });
}

const Create = z.object({
  title: z.string().min(3),
  buyer: z.string().min(2),
  buyerType: z.enum(["federal", "defense", "state", "municipal", "corporate", "international"]),
  verificationClass: z.enum(["verified_open", "supplier_registration", "prospect_lead", "predicted"]),
  sourceUrl: z.string().url().optional(),
  solicitationNumber: z.string().optional(),
  deadline: z.string().optional(),
  naics: z.string().optional(),
  category: z.string().default("General"),
  setAside: z.string().optional(),
  description: z.string().default(""),
  publishedValue: z.number().optional(),
  publishedBasis: z.enum(["ceiling", "obligated", "estimate", "published_award", "unknown"]).default("estimate"),
});

export async function POST(req: Request) {
  return handle(async () => {
    const b = await body(req, Create);
    if (b.verificationClass === "verified_open" && !b.sourceUrl) throw new Error("A verified open opportunity needs the official source URL");
    const now = new Date().toISOString();
    const screen = screenRestricted(`${b.title} ${b.description}`);
    const opp: Opportunity = {
      id: newId("man_"),
      title: b.title,
      buyer: b.buyer,
      buyerType: b.buyerType,
      verificationClass: b.verificationClass,
      solicitationNumber: b.solicitationNumber,
      deadline: b.deadline ? new Date(b.deadline).toISOString() : undefined,
      naics: b.naics,
      category: b.category,
      setAside: b.setAside || undefined,
      description: b.description,
      noticeType: b.verificationClass === "supplier_registration" ? "supplier_program" : b.verificationClass === "predicted" ? "forecast" : "solicitation",
      status: "open",
      source: "manual",
      sourceUrl: b.sourceUrl,
      lastVerifiedAt: b.sourceUrl ? now : undefined,
      discoveredAt: now,
      discoveredBy: "founder",
      publishedValue: b.publishedValue ? { amount: b.publishedValue, basis: b.publishedBasis } : undefined,
      financial: defaultFinancialInputs(),
      signals: { competition: "unknown", restricted: screen.restricted, restrictedReason: screen.reason },
      requirements: [],
      documents: [],
      tasks: [],
      pipelineStage: "Discovered",
      pipelineEnteredAt: now,
      audit: [{ at: now, actor: "founder", action: "created manually" }],
    };
    await db.upsert("opportunities", opp);
    return ok(opp, 201);
  });
}
