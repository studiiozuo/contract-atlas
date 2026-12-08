import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { getScored } from "@/lib/services";
import type { AwardRecord, Finding, ProposalDoc, Supplier } from "@/lib/types";
import { matchSuppliers } from "@/lib/agents/handlers/analysis";
import { agentById } from "@/lib/agents/registry";
import { Badge, Card, ClassBadge, EligBadge, TierBadge, cn } from "@/components/ui";
import { FinancialPanel } from "@/components/financial-panel";
import { AgentActions, ComplianceMatrix, DocumentsPanel, SignalsEditor, StageControl, TasksPanel } from "@/components/opp-client";
import { ago, date, dateTime, daysUntil, money } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function OpportunityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getScored(id);
  if (!s) notFound();
  const { opp, score } = s;
  const [awards, suppliers, findings, proposals] = await Promise.all([db.list<AwardRecord>("awards"), db.list<Supplier>("suppliers"), db.list<Finding>("findings"), db.list<ProposalDoc>("proposals")]);
  const history = awards
    .filter((a) => opp.naics && a.naics === opp.naics)
    // same buying agency first, then by value
    .sort((a, b) => Number(b.agency.toLowerCase() === opp.buyer.toLowerCase()) - Number(a.agency.toLowerCase() === opp.buyer.toLowerCase()) || b.amount - a.amount)
    .slice(0, 8);
  const supplierMatches = matchSuppliers(opp, suppliers).slice(0, 6);
  const oppFindings = findings.filter((f) => f.opportunityId === opp.id).sort((a, b) => b.at.localeCompare(a.at));
  const oppProposals = proposals.filter((p) => p.opportunityId === opp.id);
  const d = daysUntil(opp.deadline);
  const ai = opp.aiAnalysis;

  return (
    <div className="space-y-3">
      {/* Overview */}
      <div className="rounded-md border border-line bg-panel p-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              <ClassBadge value={opp.verificationClass} sample={opp.isSample} />
              <Badge tone={opp.status === "open" ? "pos" : opp.status === "unknown" ? "neutral" : "neg"}>{opp.status}</Badge>
              <Badge>{opp.buyerType}</Badge>
              {opp.isSample && <Badge tone="warn">SAMPLE DATA</Badge>}
              {opp.signals.restricted && <Badge tone="neg">Restricted: {opp.signals.restrictedReason}</Badge>}
              {opp.setAside && <Badge tone="accent">Set-aside {opp.setAside}</Badge>}
            </div>
            <h1 className="text-lg font-semibold leading-snug">{opp.title}</h1>
            <div className="mt-1 grid grid-cols-2 gap-x-6 gap-y-0.5 text-xs text-muted sm:grid-cols-4">
              <span>Solicitation: <span className="text-fg">{opp.solicitationNumber ?? "—"}</span></span>
              <span>Buyer: <span className="text-fg">{opp.buyer}</span></span>
              <span>Type: <span className="text-fg">{opp.noticeType.replace("_", " ")}</span></span>
              <span>NAICS/PSC: <span className="text-fg">{opp.naics ?? "—"} / {opp.psc ?? "—"}</span></span>
              <span>Published: <span className="text-fg">{date(opp.postedDate)}</span></span>
              <span>Deadline: <span className={cn("text-fg", d !== null && d <= 7 && "text-warn")}>{dateTime(opp.deadline)}{d !== null && d >= 0 ? ` (${d}d)` : ""}</span></span>
              <span>Value: <span className="text-fg">{opp.publishedValue ? `${money(opp.publishedValue.amount)} (${opp.publishedValue.basis})` : "not published"}</span></span>
              <span>Place: <span className="text-fg">{opp.placeOfPerformance ?? "—"}</span></span>
            </div>
            <div className="mt-1 text-xs text-muted">
              Source:{" "}
              {opp.sourceUrl ? (
                <a href={opp.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent">
                  {opp.source} <ExternalLink size={10} />
                </a>
              ) : (
                opp.source
              )}{" "}
              · last verified {ago(opp.lastVerifiedAt)} · discovered by {agentById(opp.discoveredBy)?.name ?? opp.discoveredBy}
            </div>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-2 text-center">
            <div className="rounded border border-line px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-muted">Opportunity score</div>
              <div className="mt-1"><TierBadge tier={score.tier} score={score.total} /></div>
              <div className="text-[10px] text-muted">{score.tierLabel}</div>
            </div>
            <div className="rounded border border-line px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-muted">Evidence confidence</div>
              <div className="num mt-1 text-sm font-semibold">{score.confidence}/100</div>
              <div className="text-[10px] text-muted">{score.confidenceLabel}</div>
            </div>
            <div className="rounded border border-line px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-muted">Eligibility</div>
              <div className="mt-1"><EligBadge value={score.eligibility} /></div>
            </div>
            <div className="rounded border border-line px-3 py-2" title={opp.financial.awardProbabilityBasis ?? "No basis recorded"}>
              <div className="text-[10px] uppercase tracking-wider text-muted">Est. award probability</div>
              <div className="num mt-1 text-sm font-semibold">{Math.round(opp.financial.awardProbability * 100)}%</div>
              <div className="text-[10px] text-muted">analyst estimate</div>
            </div>
          </div>
        </div>
        <div className={cn("mt-3 rounded border px-3 py-2 text-xs", score.actionable ? "border-pos/40 bg-pos/5" : "border-warn/40 bg-warn/5")}>
          <span className="font-semibold">Recommendation:</span> {score.recommendation}
          {score.gates.length > 0 && (
            <ul className="mt-1 space-y-0.5">
              {score.gates.map((g) => (
                <li key={g.code + g.message} className={g.severity === "block" ? "text-neg" : "text-warn"}>{g.severity === "block" ? "⛔" : "⚠"} {g.message}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="mt-3 space-y-2">
          <StageControl opp={opp} />
          <AgentActions oppId={opp.id} restricted={opp.signals.restricted} />
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-[1fr_380px]">
        <div className="space-y-3">
          <Card title="AI executive analysis">
            {ai ? (
              <div className="grid gap-3 text-xs md:grid-cols-2">
                {([
                  ["What does the buyer need?", ai.buyerNeed],
                  ["Why is this attractive?", ai.whyAttractive],
                  ["Can we qualify?", ai.canQualify],
                  ["Can we fulfil the requirements?", ai.canFulfill],
                  ["How much capital is required?", ai.capitalRequired],
                  ["What could we earn?", ai.potentialEarnings],
                ] as const).map(([q, a]) => (
                  <div key={q}>
                    <div className="font-medium">{q}</div>
                    <p className="text-muted">{a}</p>
                  </div>
                ))}
                <div>
                  <div className="font-medium">Primary risks</div>
                  <ul className="list-disc pl-4 text-muted">{ai.primaryRisks.map((r) => <li key={r}>{r}</li>)}</ul>
                </div>
                <div>
                  <div className="font-medium">Missing information</div>
                  <ul className="list-disc pl-4 text-muted">{ai.missingInformation.map((r) => <li key={r}>{r}</li>)}</ul>
                </div>
                <div className="text-[10.5px] text-muted md:col-span-2">Generated {dateTime(ai.generatedAt)} by {ai.model}. AI analysis is advisory; verify against the solicitation.</div>
              </div>
            ) : (
              <p className="text-xs text-muted">Not generated yet. Use “AI executive analysis” above (requires an Anthropic API key; restricted notices are never sent).</p>
            )}
          </Card>

          <Card title="Score breakdown (deterministic, 100 points)">
            <table className="w-full text-xs">
              <tbody>
                {score.components.map((c) => (
                  <tr key={c.key} className="border-b border-line/60 align-top">
                    <td className="w-56 py-1.5 pr-2">
                      <div className="font-medium">{c.label}</div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-panel-2">
                        <div className={cn("h-full rounded", c.ratio >= 0.7 ? "bg-pos" : c.ratio >= 0.4 ? "bg-warn" : "bg-neg")} style={{ width: `${c.ratio * 100}%` }} />
                      </div>
                    </td>
                    <td className="num w-20 py-1.5 text-right font-semibold">{c.points.toFixed(1)} / {c.max.toFixed(0)}</td>
                    <td className="py-1.5 pl-3 text-muted">
                      <div>{c.explanation}</div>
                      {c.evidence.length > 0 && <div>Evidence: {c.evidence.join("; ")}</div>}
                      {c.missing.length > 0 && <div className="text-warn">Missing: {c.missing.join("; ")}</div>}
                      {c.assumptions.length > 0 && <div className="italic">Assumptions: {c.assumptions.join("; ")}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-[10.5px] text-muted">
              <span>Scored {dateTime(score.scoredAt)} · source last verified {dateTime(score.lastVerifiedAt)}</span>
              <span>The score ranks fit; it is not a probability of winning.</span>
            </div>
            <div className="mt-2 border-t border-line pt-2"><SignalsEditor opp={opp} /></div>
          </Card>

          <Card title="Financial analysis" className="scroll-mt-14">
            <div id="financial" />
            <FinancialPanel oppId={opp.id} inputs={opp.financial} published={opp.publishedValue} />
          </Card>

          <Card title="Requirements & compliance matrix">
            <ComplianceMatrix oppId={opp.id} reqs={opp.requirements} />
          </Card>

          <Card title="Description">
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted">{opp.description || "No description stored. Use Extract requirements to pull the SAM.gov description, or paste document text below."}</p>
          </Card>
        </div>

        <div className="space-y-3">
          <Card title="Action plan">
            <TasksPanel opp={opp} />
          </Card>
          <Card title="Documents">
            <DocumentsPanel opp={opp} />
          </Card>
          <Card title="Historical intelligence" href="/awards">
            {history.length ? (
              <ul className="space-y-1.5 text-xs">
                {history.map((a) => (
                  <li key={a.id}>
                    <a href={a.sourceUrl} target="_blank" rel="noreferrer" className="font-medium hover:text-accent">{a.recipient}</a> <span className="num">{money(a.amount, true)}</span>
                    <div className="text-[10.5px] text-muted">{a.agency} · {date(a.startDate)} → {date(a.endDate)} · {a.awardId}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] text-muted">No stored awards for NAICS {opp.naics ?? "—"}. Run Award Intelligence or Assess competition.</p>
            )}
          </Card>
          <Card title="Supplier intelligence" href="/suppliers">
            {supplierMatches.length ? (
              <ul className="space-y-1.5 text-xs">
                {supplierMatches.map(({ supplier: sp, score: sc }) => {
                  const q = sp.quotes.filter((x) => x.opportunityId === opp.id);
                  return (
                    <li key={sp.id}>
                      <div className="flex items-center gap-1.5">
                        <Link href={`/suppliers?focus=${sp.id}`} className="font-medium hover:text-accent">{sp.name}</Link>
                        <Badge tone={sp.verification === "verified" ? "pos" : sp.verification === "contacted" ? "accent" : "warn"}>{sp.verification}</Badge>
                        <span className="text-[10px] text-muted">match {sc}</span>
                      </div>
                      <div className="text-[10.5px] text-muted">{sp.products.slice(0, 4).join(", ")} · {sp.location} {sp.leadTimeDays ? `· ${sp.leadTimeDays}d lead` : ""}</div>
                      {q.map((x) => <div key={x.id} className="text-[10.5px]">Quote: {money(x.unitPrice)}/unit × {x.quantity.toLocaleString()} {x.verified ? <span className="text-pos">(written)</span> : <span className="text-warn">(unverified)</span>}</div>)}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[11px] text-muted">No matching suppliers. Use “Find suppliers”.</p>
            )}
            <p className="mt-2 text-[10.5px] text-muted">Verify limitations on subcontracting, Buy American/Berry/TAA and manufacturing rules before relying on any partner. A contract cannot be assumed to be fully fulfillable by another company.</p>
          </Card>
          {oppProposals.length > 0 && (
            <Card title="Proposals" href="/proposals">
              <ul className="space-y-1 text-xs">
                {oppProposals.map((p) => <li key={p.id}><Link href={`/proposals?id=${p.id}`} className="hover:text-accent">{p.title}</Link> <Badge>{p.status}</Badge> v{p.versions.length}</li>)}
              </ul>
            </Card>
          )}
          <Card title="Findings & audit trail">
            <ul className="max-h-72 space-y-1 overflow-y-auto text-[11px]">
              {oppFindings.map((f) => <li key={f.id}><Badge tone={f.kind === "risk" ? "neg" : "neutral"}>{f.kind}</Badge> {f.detail}</li>)}
              {[...opp.audit].reverse().map((a, i) => (
                <li key={i} className="text-muted">{dateTime(a.at)} · {agentById(a.actor)?.name ?? a.actor} · {a.action}{a.detail ? `: ${a.detail}` : ""}</li>
              ))}
            </ul>
            {opp.lossReason && <div className="mt-2 text-xs text-neg">Loss reason: {opp.lossReason}</div>}
          </Card>
        </div>
      </div>
    </div>
  );
}
