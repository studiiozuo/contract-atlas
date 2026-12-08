import { db } from "@/lib/db";
import type { Finding } from "@/lib/types";
import { Card, Empty, PageHeader } from "@/components/ui";
import { RunAgentButton } from "@/components/run-agent-button";
import { RadarPage } from "@/components/radar-page";
import { ago } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Subcontracting() {
  const findings = (await db.list<Finding>("findings")).filter((f) => f.kind === "subcontract").sort((a, b) => b.at.localeCompare(a.at));
  return (
    <div className="space-y-3">
      <PageHeader title="Subcontracting" sub="Prime contractors winning work in your NAICS codes (USAspending), and teaming targets. Contact primes only through their published small-business / supplier liaison channels.">
        <RunAgentButton agentId="subcontract-intel" task="primes" label="Find prime contractors" />
      </PageHeader>
      <Card title={`Teaming targets (${findings.length})`}>
        {findings.length ? (
          <ul className="grid gap-2 md:grid-cols-2">
            {findings.slice(0, 30).map((f) => (
              <li key={f.id} className="rounded border border-line p-2 text-xs">
                <div className="font-medium">{f.title}</div>
                <div className="text-muted">{f.detail}</div>
                <div className="text-[10.5px] text-muted">{ago(f.at)} · {f.sources.map((s, i) => (s.url ? <a key={i} href={s.url} target="_blank" rel="noreferrer" className="text-accent">{s.label}</a> : s.label))}</div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No teaming targets yet. Add NAICS codes to your profile and run “Find prime contractors”.</Empty>
        )}
        <p className="mt-2 text-[10.5px] text-muted">Historical award recipients are potential teaming partners, not confirmed subcontracting opportunities. Verify limitations on subcontracting (FAR 52.219-14) for set-aside work.</p>
      </Card>
      <RadarPage title="Subcontracting-relevant opportunities" sub="All opportunities; filter by category to find primes' needs." />
    </div>
  );
}
