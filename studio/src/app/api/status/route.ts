import { ok } from "@/lib/api";
import { integrationStatus } from "@/lib/status";

export const dynamic = "force-dynamic";
export async function GET() {
  return ok(await integrationStatus());
}
