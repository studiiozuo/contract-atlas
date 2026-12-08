import "server-only";
import { NextResponse } from "next/server";
import { ZodError, type z } from "zod";

export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}
export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}
export async function body<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  const json = await req.json().catch(() => {
    throw new ZodError([]);
  });
  return schema.parse(json);
}
export function handle(fn: () => Promise<Response>): Promise<Response> {
  return fn().catch((e: unknown) => {
    if (e instanceof ZodError) return fail(`Invalid request: ${e.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
    console.error(e);
    return fail(e instanceof Error ? e.message : "Server error", 500);
  });
}
