import { route } from "@/lib/http";
import { revenueSeries } from "@/lib/metrics";
import { rangeFrom } from "@/lib/range";

export const GET = route("viewer", async (req, s) => {
  const u = new URL(req.url);
  const bucket = (["day", "week", "month"] as const).find((b) => b === u.searchParams.get("bucket")) ?? "day";
  const { from, to } = rangeFrom(u.searchParams);
  return { bucket, series: await revenueSeries(s.orgId, bucket, from, to) };
});
