import { rangeFrom } from "@/lib/range";
import { plain, requireSession } from "@/lib/page";
import { revenueView } from "@/lib/views/revenue";
import { RevenueCenter } from "@/components/revenue/revenue-center";

export const metadata = { title: "Revenue Center" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const q = new URLSearchParams();
  for (const k of ["range", "from", "to"]) if (typeof sp[k] === "string") q.set(k, sp[k] as string);
  if (!q.has("range") && !q.has("from") && !q.has("to")) q.set("range", "30d");
  const { from, to } = rangeFrom(q);
  const view = await revenueView(s.orgId, from, to);
  return <RevenueCenter view={plain(view)} query={q.toString()} range={q.get("range") ?? "custom"} from={q.get("from") ?? ""} to={q.get("to") ?? ""} role={s.role} />;
}
