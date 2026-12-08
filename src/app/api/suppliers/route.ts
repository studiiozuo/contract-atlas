import { z } from "zod";
import { db, newId } from "@/lib/db";
import { body, handle, ok } from "@/lib/api";
import type { Supplier } from "@/lib/types";

export const dynamic = "force-dynamic";
export async function GET() {
  return ok(await db.list<Supplier>("suppliers"));
}

export const SupplierInput = z.object({
  name: z.string().min(2),
  website: z.string().optional(),
  contactEmail: z.string().optional(),
  contactPhone: z.string().optional(),
  quoteRequestMethod: z.string().optional(),
  products: z.array(z.string()).default([]),
  naicsCodes: z.array(z.string()).default([]),
  location: z.string().default(""),
  capacity: z.string().optional(),
  leadTimeDays: z.number().optional(),
  minimumOrder: z.string().optional(),
  certifications: z.array(z.string()).default([]),
  experience: z.string().optional(),
  verification: z.enum(["unverified", "contacted", "verified"]).default("unverified"),
});

export async function POST(req: Request) {
  return handle(async () => {
    const b = await body(req, SupplierInput);
    const s: Supplier = { id: newId("sup_"), ...b, source: "manual", quotes: [], communications: [] };
    return ok(await db.upsert("suppliers", s), 201);
  });
}
