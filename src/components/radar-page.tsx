import { listScored } from "@/lib/services";
import { toRow } from "@/lib/rows";
import type { BuyerType } from "@/lib/types";
import { Radar } from "./radar";
import { PageHeader, SampleBanner } from "./ui";
import { NewOpportunityButton } from "./new-opportunity";
import { SamSearch } from "./sam-search";

export async function RadarPage({ title, sub, buyerType, q }: { title: string; sub: string; buyerType?: BuyerType; q?: string }) {
  const rows = (await listScored((o) => !buyerType || o.buyerType === buyerType)).map(toRow);
  return (
    <div>
      <PageHeader title={title} sub={sub}>
        <NewOpportunityButton defaultBuyerType={buyerType} />
      </PageHeader>
      <SampleBanner show={rows.some((r) => r.isSample)} />
      {(!buyerType || buyerType === "federal" || buyerType === "defense") && <SamSearch />}
      <Radar rows={rows} preset={buyerType ? { buyerType } : undefined} initialQuery={q} />
    </div>
  );
}
