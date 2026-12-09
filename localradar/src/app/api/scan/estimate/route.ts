import { z } from "zod";
import { SKU } from "@/lib/places/core";
import { errorResponse, json } from "@/lib/server/http";
import { estimate } from "@/lib/server/usage";

const Body = z.object({
  nearby: z.number().int().min(0).max(200),
  text: z.number().int().min(0).max(200),
  level: z.enum(["basic", "contact"]).default("contact"),
});

export async function POST(req: Request) {
  try {
    const b = Body.parse(await req.json());
    return json(await estimate([{ sku: SKU.nearby(b.level), count: b.nearby }, { sku: SKU.text(b.level), count: b.text }]));
  } catch (e) {
    return errorResponse(e);
  }
}
