import Link from "next/link";
import { db } from "@/lib/db";
import { filteredLeads, readFilter } from "@/lib/filters";
import { locate } from "@/lib/engine/geo";
import { priorityColor } from "@/lib/engine/scoring";
import { demoScope, type SP } from "@/lib/view";
import { getIndustries } from "@/lib/services";
import { searchProvider } from "@/lib/integrations/search";
import type { Campaign } from "@/lib/types";
import { Badge, Card, Empty, fmtTime, Notice, PageHeader, usd } from "@/components/ui";
import { FilterBar, LeadTable } from "@/components/lead-table";
import { RadarMap, type MapPoint } from "@/components/radar-map";
import { ActionButton, Disclosure, RecordForm } from "@/components/client";
import { DemoScope } from "@/components/demo-scope";

const EXAMPLES = [
  "Find 50 AI startups in California that raised funding in the last 12 months and need animated product explainers.",
  "Find 30 independent music labels in Atlanta that could use animated music videos.",
  "Find 40 corporate training companies in Texas with outdated video content.",
];

export default async function RadarPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const f = readFilter(sp);
  const scope = await demoScope(sp);
  const [{ rows, all }, campaigns, industries] = await Promise.all([filteredLeads(f, scope.include), db.list<Campaign>("campaigns"), getIndustries()]);
  const provider = searchProvider();
  const points: MapPoint[] = [];
  for (const c of rows) {
    const p = locate(c);
    if (p) points.push({ id: c.id, name: c.name, score: c.score, lat: p.lat, lng: p.lng, precision: p.precision, color: priorityColor(c.score).hex, industry: c.industry, place: [c.city, c.state, c.country].filter(Boolean).join(", "), demo: c.demo });
  }
  const unplotted = rows.length - points.length;
  const recent = campaigns.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);

  return (
    <>
      <PageHeader title="Global Lead Radar" sub="Every discovered company placed by its published location (city, state or country centroid — never a street address). Click a marker to open the full profile." />
      <DemoScope scope={scope} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Natural-language search campaign" className="xl:col-span-2">
          {!provider && <Notice tone="amber">No search provider configured (BRAVE_API_KEY or ANTHROPIC_API_KEY). Campaigns can be saved but discovery will not run until one is added.</Notice>}
          <RecordForm url="/api/campaigns" submit="Create & run campaign" fields={[{ name: "prompt", label: "Describe the leads you want", type: "textarea", required: true, placeholder: EXAMPLES[0] }]} extra={{ run: true }} />
          <div className="mt-2 text-[12px] text-muted">
            Examples: {EXAMPLES.map((e, i) => <span key={i} className="mt-1 block">“{e}”</span>)}
          </div>
          <p className="mt-2 text-[11.5px] text-muted">The request is converted into a structured search job and saved. Discovery uses public search results only; requested counts are targets, not guarantees. Search provider: <b>{provider ?? "none"}</b>.</p>
        </Card>
        <Card title="Campaigns" dense>
          {recent.length ? (
            <ul className="divide-y divide-line text-[13px]">
              {recent.map((c) => (
                <li key={c.id} className="space-y-1 px-4 py-2.5">
                  <div className="line-clamp-2">{c.prompt}</div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                    <Badge tone={c.status === "completed" ? "green" : c.status === "failed" ? "red" : c.status === "running" || c.status === "queued" ? "blue" : "slate"}>{c.status}</Badge>
                    <span className="num">{c.discovered}/{c.parsed.count} found</span>·<span className="num">{c.duplicates} dupes skipped</span>·<span className="num">{usd(c.costUsd, 2)}</span>·<span>{fmtTime(c.createdAt)}</span>
                  </div>
                  <div className="text-[11.5px] text-muted">Parsed by {c.parsedBy}: {[...c.parsed.industries, ...c.parsed.locations].join(", ") || "general"}{c.parsed.requireFunding ? " · funded" : ""}</div>
                  {c.error && <div className="text-[11.5px] text-red-600">{c.error}</div>}
                  <div className="flex gap-2">
                    {c.companyIds.length > 0 && <Link href={`/companies?campaign=${c.id}`} className="text-[12px] text-blue-600 hover:underline">View leads</Link>}
                    {["draft", "completed", "failed", "cancelled"].includes(c.status) && <ActionButton url={`/api/campaigns/${c.id}`} data={{ op: "run" }} className="!px-2 !py-0.5 !text-[12px]">Run again</ActionButton>}
                    {["queued", "running"].includes(c.status) && <ActionButton url={`/api/campaigns/${c.id}`} data={{ op: "cancel" }} tone="danger" className="!px-2 !py-0.5 !text-[12px]">Cancel</ActionButton>}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4"><Empty>No campaigns yet.</Empty></div>
          )}
        </Card>
      </div>

      <div className="mt-4">
        <FilterBar f={f} all={all} action="/radar" />
      </div>
      <Card title={`Map — ${points.length} plotted`} action={unplotted > 0 ? <span className="text-[12px] text-muted">{unplotted} without a known location</span> : null}>
        <RadarMap points={points} />
      </Card>
      <div className="mt-4"><Disclosure label="Add company manually" tone="primary">
        <RecordForm
          url="/api/companies"
          submit="Add & research"
          navigate="/companies/{company.id}"
          fields={[
            { name: "name", label: "Company name", required: true },
            { name: "website", label: "Website", required: true, placeholder: "acme.com", help: "Duplicates are detected by normalized domain." },
            { name: "industry", label: "Industry", type: "select", required: true, options: industries.map((i) => ({ value: i.name, label: i.name })) },
            { name: "country", label: "Country", placeholder: "United States" },
            { name: "state", label: "State / region", placeholder: "CA" },
            { name: "city", label: "City" },
            { name: "description", label: "Notes / description (stored as unverified)", type: "textarea" },
          ]}
        />
      </Disclosure></div>
      <Card title={`${rows.length} companies`} dense className="mt-4">
        <LeadTable rows={rows} />
      </Card>
    </>
  );
}
