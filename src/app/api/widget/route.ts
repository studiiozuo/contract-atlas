import { fail, handle, ok } from "@/lib/api";
import { safeEqual } from "@/lib/auth";
import { listScored } from "@/lib/services";
import { toRow } from "@/lib/rows";
import { buildWidgetSummary } from "@/lib/widget";

export const dynamic = "force-dynamic";

// Read-only summary for the iPhone home-screen widget. Excluded from the password gate
// (src/proxy.ts) and instead requires "Authorization: Bearer $WIDGET_TOKEN".
export async function GET(req: Request) {
  const token = process.env.WIDGET_TOKEN;
  if (!token) return fail("WIDGET_TOKEN is not configured", 503);
  if (!safeEqual(req.headers.get("authorization") ?? "", `Bearer ${token}`)) return fail("unauthorized", 401);
  return handle(async () => {
    const rows = (await listScored()).map(toRow);
    return ok(buildWidgetSummary(rows));
  });
}
