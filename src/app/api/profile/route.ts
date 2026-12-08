import { z } from "zod";
import { db } from "@/lib/db";
import { body, handle, ok } from "@/lib/api";
import { blankProfile, getActiveProfile, saveSettings } from "@/lib/services";
import type { CompanyProfile } from "@/lib/types";

export const dynamic = "force-dynamic";
export async function GET() {
  return ok({ active: await getActiveProfile(), all: await db.list<CompanyProfile>("company_profiles") });
}

// Full-document replace of the active profile (validated loosely; the UI sends the whole object).
const Cred = z.object({ name: z.string(), verified: z.boolean(), expires: z.string().optional(), note: z.string().optional() });
const Profile = z.object({
  id: z.string(),
  name: z.string().min(1),
  entityType: z.string(),
  location: z.string(),
  state: z.string().optional(),
  industries: z.array(z.string()),
  naicsCodes: z.array(z.string().regex(/^\d{2,6}$/, "NAICS codes are 2–6 digits")),
  productsServices: z.string(),
  capabilities: z.array(z.string()),
  availableCash: z.number().min(0),
  maxWorkingCapital: z.number().min(0),
  employees: z.number().min(0),
  supplierRelationships: z.array(z.string()),
  serviceArea: z.array(z.string()),
  designations: z.array(Cred),
  certifications: z.array(Cred),
  samRegistered: Cred,
  uei: z.string().optional(),
  cageCode: z.string().optional(),
  insurance: z.object({ generalLiability: z.number(), professionalLiability: z.number(), verified: z.boolean() }),
  bondingCapacity: z.number(),
  pastPerformance: z.array(z.object({ title: z.string(), customer: z.string(), value: z.number(), year: z.number(), verified: z.boolean() })),
  productionCapacity: z.string(),
  preferences: z.object({ minContractValue: z.number(), maxContractValue: z.number(), preferredBuyerTypes: z.array(z.enum(["federal", "defense", "state", "municipal", "corporate", "international"])), excludeKeywords: z.array(z.string()) }),
  scoringProfileId: z.string().optional(),
});

export async function PUT(req: Request) {
  return handle(async () => {
    const p = await body(req, Profile);
    return ok(await db.upsert<CompanyProfile>("company_profiles", { ...p, updatedAt: new Date().toISOString() }));
  });
}

const Action = z.object({ action: z.enum(["create", "switch", "delete"]), id: z.string().optional(), name: z.string().optional() });
export async function POST(req: Request) {
  return handle(async () => {
    const b = await body(req, Action);
    if (b.action === "create") {
      const p = { ...blankProfile(), name: b.name ?? "New company" };
      await db.upsert("company_profiles", p);
      await saveSettings({ activeProfileId: p.id });
      return ok(p, 201);
    }
    if (b.action === "switch" && b.id) {
      await saveSettings({ activeProfileId: b.id });
      return ok({ ok: true });
    }
    if (b.action === "delete" && b.id) {
      const all = await db.list<CompanyProfile>("company_profiles");
      if (all.length <= 1) throw new Error("Cannot delete the only profile");
      await db.remove("company_profiles", b.id);
      const active = await getActiveProfile();
      if (active.id === b.id) await saveSettings({ activeProfileId: all.find((p) => p.id !== b.id)!.id });
      return ok({ ok: true });
    }
    throw new Error("Invalid action");
  });
}
