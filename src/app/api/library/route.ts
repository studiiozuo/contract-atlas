import { z } from "zod";
import { db, newId } from "@/lib/db";
import { body, handle, ok } from "@/lib/api";

// Company knowledge library used by the Proposal Architect (capability statements, past performance
// write-ups, resumes, certifications, pricing notes). Text only; mark items verified once checked.
type Item = { id: string; kind: string; name: string; text: string; verified: boolean; addedAt: string };
type Lib = { id: "library"; items: Item[] };

async function load(): Promise<Lib> {
  return (await db.get<Lib>("settings", "library")) ?? { id: "library", items: [] };
}
export async function GET() {
  return ok((await load()).items);
}
export async function POST(req: Request) {
  return handle(async () => {
    const b = await body(req, z.object({ kind: z.string(), name: z.string().min(1), text: z.string().min(1).max(200_000), verified: z.boolean().default(false) }));
    const lib = await load();
    lib.items.push({ id: newId("lib_"), ...b, addedAt: new Date().toISOString() });
    await db.upsert("settings", lib);
    return ok(lib.items, 201);
  });
}
export async function PATCH(req: Request) {
  return handle(async () => {
    const b = await body(req, z.object({ id: z.string(), verified: z.boolean().optional(), remove: z.boolean().optional() }));
    const lib = await load();
    lib.items = b.remove ? lib.items.filter((i) => i.id !== b.id) : lib.items.map((i) => (i.id === b.id ? { ...i, verified: b.verified ?? i.verified } : i));
    await db.upsert("settings", lib);
    return ok(lib.items);
  });
}
