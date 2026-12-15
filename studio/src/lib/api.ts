import "server-only";
import { NextResponse } from "next/server";
import { ZodError, type z } from "zod";
import { BudgetError } from "./services";

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function body<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 2_000_000) throw new ZodError([{ code: "custom", path: [], message: "body too large", input: undefined }]);
  const json = await req.json().catch(() => ({}));
  return schema.parse(json);
}

export function handle(fn: () => Promise<Response>): Promise<Response> {
  return fn().catch((e: unknown) => {
    if (e instanceof ZodError) return fail(`Invalid request: ${e.issues.map((i) => `${i.path.join(".") || "body"} ${i.message}`).join("; ")}`);
    if (e instanceof BudgetError) return fail(e.message, 402);
    console.error(e);
    return fail(e instanceof Error ? e.message : "Server error", 500);
  });
}
