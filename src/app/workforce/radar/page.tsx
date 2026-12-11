import { RadarClient } from "@/components/pw/a-radar";
import { PageTitle } from "@/components/pw/ui";
import { currentStore } from "@/lib/pw/ops";
import { CATEGORY_LABELS } from "@/lib/pw/scoring";
import { loadWorkspace, scoredOpportunities } from "@/lib/pw/views";

export const dynamic = "force-dynamic";

export default async function RadarPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const sp = await searchParams;
  const w = await loadWorkspace(await currentStore());
  const opps = scoredOpportunities(w);
  const agents = Object.fromEntries(w.agents.map((a) => [a.id, `${a.name} (${a.title})`]));
  return (
    <div>
      <PageTitle
        kicker="Opportunity Radar"
        title="Authorized opportunity discovery"
        sub="Opportunities enter only through manual import, official APIs, the storefront or referrals — never scraping. Compliance is a mandatory gate: blocked listings score 0 and cannot proceed. Scores rank work; they are not win probabilities."
      />
      <RadarClient opps={opps} agents={agents} categories={CATEGORY_LABELS} initialId={sp.id} />
    </div>
  );
}
