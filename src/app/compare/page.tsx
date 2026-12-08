import Link from "next/link";
import { getScored } from "@/lib/services";
import { Card, ClassBadge, EligBadge, PageHeader, TierBadge } from "@/components/ui";
import { date, money, pct } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Compare({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const ids = ((await searchParams).ids ?? "").split(",").filter(Boolean).slice(0, 4);
  const items = (await Promise.all(ids.map(getScored))).filter((x): x is NonNullable<typeof x> => !!x);
  const rows: [string, (i: (typeof items)[number]) => React.ReactNode][] = [
    ["Score", (i) => <TierBadge tier={i.score.tier} score={i.score.total} />],
    ["Class", (i) => <ClassBadge value={i.opp.verificationClass} />],
    ["Confidence", (i) => `${i.score.confidenceLabel} (${i.score.confidence})`],
    ["Eligibility", (i) => <EligBadge value={i.score.eligibility} />],
    ["Buyer", (i) => i.opp.buyer],
    ["Deadline", (i) => date(i.opp.deadline)],
    ["Published value", (i) => money(i.opp.publishedValue?.amount)],
    ["Est. revenue", (i) => money(i.score.financial.revenue)],
    ["Contribution profit", (i) => money(i.score.financial.contributionProfit)],
    ["Margin", (i) => pct(i.score.financial.contributionMargin, 1)],
    ["Peak working capital", (i) => money(i.score.financial.peakWorkingCapital)],
    ["Capital efficiency", (i) => pct(i.score.financial.capitalEfficiency)],
    ["Expected value", (i) => money(i.score.financial.expectedValue)],
    ["Award probability (assumed)", (i) => pct(i.opp.financial.awardProbability)],
    ...(items[0]?.score.components ?? []).map((c, idx) => [c.label, (i: (typeof items)[number]) => `${i.score.components[idx].points.toFixed(1)} / ${c.max.toFixed(0)}`] as [string, (i: (typeof items)[number]) => React.ReactNode]),
    ["Gates", (i) => i.score.gates.map((g) => g.message).join(" · ") || "none"],
    ["Recommendation", (i) => i.score.recommendation],
  ];
  return (
    <div>
      <PageHeader title="Compare opportunities" sub="Side-by-side score components and financials." />
      <Card dense>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line">
                <th className="w-48 px-3 py-2" />
                {items.map((i) => (
                  <th key={i.opp.id} className="px-3 py-2 text-left">
                    <Link href={`/opportunities/${i.opp.id}`} className="hover:text-accent">{i.opp.title}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, fn]) => (
                <tr key={label} className="border-b border-line/60">
                  <td className="px-3 py-1.5 text-muted">{label}</td>
                  {items.map((i) => (
                    <td key={i.opp.id} className="num px-3 py-1.5">{fn(i)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
