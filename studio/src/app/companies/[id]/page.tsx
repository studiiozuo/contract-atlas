import Link from "next/link";
import { notFound } from "next/navigation";
import { loadProfile } from "@/lib/leads";
import { db } from "@/lib/db";
import { getIndustries, getSettings } from "@/lib/services";
import { TIER_LABEL } from "@/lib/engine/scoring";
import { STAGE_LABEL, type PortfolioProject } from "@/lib/types";
import { Badge, Card, DemoTag, Empty, Ext, fmtDate, fmtTime, Notice, Prov, ScoreBadge, StageBadge, Table, td, usd, compact } from "@/components/ui";
import { ActionButton, Disclosure, RecordForm } from "@/components/client";
import { StageMover } from "@/components/stage-mover";

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await loadProfile(id);
  if (!p) notFound();
  const [settings, portfolio, industries] = await Promise.all([getSettings(), db.list<PortfolioProject>("portfolio_projects"), getIndustries()]);
  const c = p.company;
  const url = `/api/companies/${c.id}/actions`;
  const pkg = settings.packages.find((x) => x.id === c.recommendedPackageId);
  const raised = p.funding.filter((f) => f.kind === "raised" && f.amountUsd).reduce((s, f) => s + (f.amountUsd ?? 0), 0);
  const a = p.audit;
  const demoNote = c.demo ? "Demonstration record — live research is disabled." : undefined;

  return (
    <>
      <div className="mb-1 text-[12px] text-muted"><Link href="/companies" className="hover:underline">Company Intelligence</Link> /</div>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-[22px] font-semibold tracking-tight">{c.name} <DemoTag demo={c.demo} /></h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
            <Ext href={c.website}>{c.domain}</Ext>
            <span>{c.industry}</span>
            <span>{[c.city, c.state, c.country].filter(Boolean).join(", ") || "Location unknown"}</span>
            <span>Discovered {fmtDate(c.discoveredAt)} by {c.discoveredBy}</span>
            <span>Last verified {fmtDate(c.lastVerifiedAt)}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <ScoreBadge score={c.score} tier={c.tier} />
            <StageBadge stage={c.stage} />
            <Badge tone={c.confidence === "high" ? "green" : c.confidence === "medium" ? "amber" : "slate"}>Research confidence: {c.confidence}</Badge>
            {c.buyingIntent === "confirmed" && <Badge tone="green">Confirmed buying intent</Badge>}
            {c.buyingIntent === "speculative" && <Badge tone="orange">Speculative intent</Badge>}
          </div>
        </div>
      </div>
      {c.demo && <Notice tone="red">This is a fictional demonstration company on a reserved .example domain. It cannot be researched live or contacted.</Notice>}

      <Card title="Actions" className="mb-4">
        <div className="flex flex-wrap gap-2">
          <ActionButton url={url} data={{ action: "refresh" }} tone="primary" disabled={c.demo} title={demoNote}>Refresh intelligence</ActionButton>
          <ActionButton url={url} data={{ action: "research_contacts" }} disabled={c.demo} title={demoNote}>Research decision-makers</ActionButton>
          <ActionButton url={url} data={{ action: "funding" }} disabled={c.demo} title={demoNote}>Research funding</ActionButton>
          <ActionButton url={url} data={{ action: "competitors" }} disabled={c.demo} title={demoNote}>Analyze competitors</ActionButton>
          <ActionButton url={url} data={{ action: "rescore" }}>Recalculate score</ActionButton>
          <ActionButton url={url} data={{ action: "concepts" }}>Generate concepts</ActionButton>
          <ActionButton url={url} data={{ action: "match" }}>Match portfolio</ActionButton>
          <ActionButton url={url} data={{ action: "proposal" }} navigate="/proposals/{proposal.id}">Generate proposal</ActionButton>
          <ActionButton url={url} data={{ action: "outreach" }}>Draft outreach</ActionButton>
          <ActionButton url={url} data={{ action: "pipeline" }}>Add to pipeline</ActionButton>
          <a href={`/api/companies/${c.id}/report`} className="inline-flex items-center rounded-lg border border-line bg-white px-3 py-1.5 text-[13px] font-medium hover:bg-slate-50">Export report</a>
          <ActionButton url={url} data={{ action: "contacted" }} confirm="Record that this company was contacted outside the app? Follow-ups will be scheduled.">Mark as contacted</ActionButton>
        </div>
        <div className="mt-3">
          <Disclosure label="Schedule follow-up">
            <RecordForm url={url} extra={{ action: "followup" }} submit="Schedule" fields={[{ name: "dueAt", label: "Due", type: "datetime-local", required: true }, { name: "note", label: "Note", required: true, placeholder: "Check whether they watched the pilot sample" }]} />
          </Disclosure>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Overview" className="xl:col-span-2">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
            <Item k="Description">{c.description ? <>{c.description} <Prov p={c.descriptionSource} /></> : <Missing />}</Item>
            <Item k="Company size">{c.sizeVerified ? <>{c.sizeVerified} {c.sizeSource && <Ext href={c.sizeSource}>source</Ext>}</> : <Missing what="No verified size" />}</Item>
            <Item k="Animation opportunity">{c.animationOpportunity ? <>{c.animationOpportunity} <Prov p={c.animationOpportunitySource} /></> : <Missing />}</Item>
            <Item k="Recommended package">{pkg ? `${pkg.name} — ${usd(pkg.priceUsd)}${pkg.priceIsFloor ? "+" : ""}` : <Missing />}</Item>
            <Item k="Estimated contract value">{c.estimatedValueUsd ? <>{usd(c.estimatedValueUsd)} <Prov p="estimate" /></> : <Missing />}</Item>
            <Item k="Recurring revenue potential">{c.recurringPotential ? <>{c.recurringPotential}{c.recurringMonthlyUsd ? ` · ~${usd(c.recurringMonthlyUsd)}/mo` : ""} <Prov p="estimate" /></> : <Missing />}</Item>
            <Item k="Verified funds raised">{raised ? usd(raised) : <Missing what="None verified" />}</Item>
            <Item k="Recommended next action"><b>{c.nextAction ?? "—"}</b></Item>
            <Item k="Social profiles">
              {c.socialLinks.length ? <span className="flex flex-wrap gap-2">{c.socialLinks.map((s) => <Ext key={s.url} href={s.url}>{s.platform}</Ext>)}</span> : <Missing what="None found on website" />}
            </Item>
            <Item k="Notes">{c.notes || <span className="text-muted">—</span>}</Item>
          </dl>
        </Card>
        <Card title="Lead score" action={c.score !== undefined ? <span className="num text-[20px] font-semibold">{c.score}<span className="text-[13px] text-muted">/100</span></span> : null}>
          {p.score ? (
            <div className="space-y-3">
              <div className="text-[12px] text-muted">{TIER_LABEL[p.score.tier]} · computed {fmtTime(p.score.computedAt)}</div>
              {p.score.breakdown.map((b) => (
                <details key={b.key} className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px]">
                    <span className="flex-1">{b.label}</span>
                    <span className="num font-semibold">{b.points}/{b.max}</span>
                  </summary>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{ width: `${(b.points / b.max) * 100}%` }} /></div>
                  <ul className="mt-1.5 space-y-1 text-[12px]">
                    {b.evidence.map((e, i) => <li key={i} className="flex flex-wrap items-center gap-1"><Prov p={e.provenance} /> {e.text} {e.source && <Ext href={e.source}>source</Ext>}</li>)}
                    {b.missing.map((m, i) => <li key={`m${i}`} className="text-muted">Missing: {m}</li>)}
                  </ul>
                </details>
              ))}
              {p.score.history.length > 1 && <div className="text-[11.5px] text-muted">History: {p.score.history.slice(-6).map((h) => h.total).join(" → ")}</div>}
            </div>
          ) : (
            <Empty>Not scored yet.</Empty>
          )}
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Website intelligence">
          {a ? (
            <div className="space-y-3 text-[13px]">
              <div className="text-[12px] text-muted">Fetched {fmtTime(a.fetchedAt)} · HTTP {a.httpStatus} · {a.pagesFetched.length} page(s) · robots.txt {a.robotsAllowed ? "allows" : "disallows"} {a.error && <span className="text-red-600">· {a.error}</span>}</div>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={a.hasVideo ? "blue" : "slate"}>{a.hasVideo ? `${a.videoEmbeds.length} video embed(s)` : "No video embeds"}</Badge>
                <Badge tone={a.animationMentioned ? "blue" : "slate"}>{a.animationMentioned ? "Mentions animation" : "No animation mentioned"}</Badge>
                <Badge>{a.wordCount.toLocaleString()} words</Badge>
                {a.productComplexityHints.slice(0, 4).map((h) => <Badge key={h}>{h}</Badge>)}
              </div>
              {a.title && <div><span className="text-muted">Title:</span> {a.title} <Prov p={c.demo ? "demo" : "verified"} /></div>}
              {a.metaDescription && <div><span className="text-muted">Meta description:</span> {a.metaDescription}</div>}
              {a.interpretation ? (
                <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-3">
                  <div className="mb-1.5 flex items-center gap-2 text-[12px] font-medium text-violet-800">Opportunity report <Prov p={c.demo ? "demo" : "ai_interpretation"} /></div>
                  <p className="leading-relaxed">{a.interpretation.opportunityReport}</p>
                  <dl className="mt-2 grid grid-cols-1 gap-2 text-[12.5px] sm:grid-cols-2">
                    <Item k="Business model">{a.interpretation.businessModel}</Item>
                    <Item k="Target customers">{a.interpretation.targetCustomers}</Item>
                    <Item k="Products">{a.interpretation.products.join(", ")}</Item>
                    <Item k="Brand identity">{a.interpretation.brandIdentity}</Item>
                    <Item k="Marketing quality">{a.interpretation.marketingQuality}</Item>
                    <Item k="Content quality">{a.interpretation.contentQuality}</Item>
                    <Item k="Product complexity">{a.interpretation.productComplexity}</Item>
                    <Item k="Missing animation assets">{a.interpretation.missingAnimationAssets.join(", ")}</Item>
                    <Item k="Storytelling opportunities">{a.interpretation.storytellingOpportunities.join("; ")}</Item>
                  </dl>
                </div>
              ) : (
                <p className="text-[12px] text-muted">No AI interpretation (requires ANTHROPIC_API_KEY). Facts above come directly from the page.</p>
              )}
              {a.emailsFound.length > 0 && <div className="text-[12px]"><span className="text-muted">Emails published on site:</span> {a.emailsFound.map((e) => <span key={e.email} className="mr-2">{e.email} (<Ext href={e.pageUrl}>page</Ext>)</span>)}</div>}
            </div>
          ) : (
            <Empty>No website audit yet. Use “Refresh intelligence”.</Empty>
          )}
        </Card>

        <Card title="Social media intelligence">
          {p.social.length ? (
            <Table head={["Platform", "Followers", "Posts/30d", "Animation", "Source"]}>
              {p.social.map((s) => (
                <tr key={s.id}>
                  <td className={td}><Ext href={s.url}>{s.platform}</Ext></td>
                  <td className={`${td} num`}>{s.followers !== undefined ? compact(s.followers) : "—"}</td>
                  <td className={`${td} num`}>{s.postsLast30Days ?? "—"}</td>
                  <td className={td}>{s.hasAnimation === undefined ? "—" : s.hasAnimation ? "Yes" : "No"}</td>
                  <td className={td}><Badge tone={s.dataSource === "youtube_api" ? "green" : s.dataSource === "demo" ? "red" : "slate"}>{s.dataSource.replace("_", " ")}</Badge></td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No social profiles audited.</Empty>
          )}
          {p.social.some((s) => s.contentGaps.length) && (
            <ul className="mt-2 list-disc pl-5 text-[12.5px] text-muted">{[...new Set(p.social.flatMap((s) => s.contentGaps))].map((g) => <li key={g}>{g}</li>)}</ul>
          )}
          <p className="mt-2 text-[11.5px] text-muted">Metrics are collected only through official APIs (YouTube Data API). Other platforms are recorded as links without scraping behind logins.</p>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Funding & growth" action={<Disclosure label="Add">
          <RecordForm url="/api/records/funding_events" extra={{ companyId: c.id }} fields={[
            { name: "kind", label: "Type", type: "select", required: true, options: [{ value: "raised", label: "Funds raised" }, { value: "offering_target", label: "Offering target (not raised)" }, { value: "launch", label: "Product launch" }, { value: "accelerator", label: "Accelerator" }, { value: "hiring", label: "Marketing hiring" }] },
            { name: "round", label: "Round", placeholder: "Seed" }, { name: "amountUsd", label: "Amount (USD)", type: "number" }, { name: "announcedOn", label: "Date", type: "date" },
            { name: "sourceUrl", label: "Source URL", type: "url", required: true, wide: true }, { name: "summary", label: "Summary", wide: true },
          ]} />
        </Disclosure>}>
          {p.funding.length ? (
            <ul className="space-y-2 text-[13px]">
              {p.funding.map((f) => (
                <li key={f.id} className="rounded-lg border border-line p-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={f.kind === "raised" ? "green" : f.kind === "offering_target" ? "amber" : "blue"}>{f.kind === "offering_target" ? "Offering target — not funds raised" : f.kind}</Badge>
                    {f.round && <span className="font-medium">{f.round}</span>}
                    {f.amountUsd ? <span className="num font-medium">{usd(f.amountUsd)}</span> : null}
                    <span className="text-muted">{f.announcedOn ?? ""}</span>
                    <Prov p={f.provenance} /> <Badge>confidence {f.confidence}</Badge>
                  </div>
                  {f.summary && <div className="mt-1 text-[12.5px]">{f.summary}</div>}
                  <div className="mt-1 text-[12px]"><Ext href={f.sourceUrl} /></div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No funding or growth events found.</Empty>
          )}
        </Card>

        <Card title="Buying intent signals">
          {p.signals.length ? (
            <ul className="space-y-2 text-[13px]">
              {p.signals.map((s) => (
                <li key={s.id} className="rounded-lg border border-line p-2.5">
                  <div className="flex flex-wrap items-center gap-1.5"><Badge tone={s.classification === "confirmed" ? "green" : "orange"}>{s.classification}</Badge><Badge>{s.kind.replace("_", " ")}</Badge><span className="font-medium">{s.title}</span> <DemoTag demo={s.demo} /></div>
                  <div className="mt-1 text-[12.5px]">{s.summary}</div>
                  <blockquote className="mt-1 border-l-2 border-line pl-2 text-[12px] text-muted">“{s.evidence}”</blockquote>
                  <div className="mt-1 text-[12px]"><Ext href={s.sourceUrl} /> · {fmtDate(s.detectedAt)}</div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No buying signals linked to this company.</Empty>
          )}
        </Card>
      </div>

      <Card title="Decision-makers" className="mt-4" dense action={<Disclosure label="Add contact">
        <RecordForm url="/api/records/contacts" extra={{ companyId: c.id }} fields={[
          { name: "name", label: "Name", required: true }, { name: "title", label: "Title", required: true },
          { name: "email", label: "Email (only if publicly listed)", type: "email" }, { name: "emailSource", label: "Page where the email is listed", type: "url" },
          { name: "profileUrl", label: "Professional profile URL", type: "url" }, { name: "source", label: "Source (URL or how you know)", required: true },
          { name: "verification", label: "Verification", type: "select", required: true, options: [{ value: "verified", label: "Verified" }, { value: "unverified", label: "Unverified" }] },
          { name: "roleCategory", label: "Role", type: "select", options: ["executive", "marketing", "creative", "music", "agency", "other"].map((v) => ({ value: v, label: v })) },
        ]} />
      </Disclosure>}>
        {p.contacts.length ? (
          <Table head={["Name", "Title", "Email", "Profile", "Source", "Status"]}>
            {p.contacts.map((x) => (
              <tr key={x.id}>
                <td className={`${td} font-medium`}>{x.name} <DemoTag demo={x.demo} /></td>
                <td className={td}>{x.title}</td>
                <td className={td}>{x.email ? <>{x.email}{x.emailSource && <> · <Ext href={x.emailSource}>listed here</Ext></>}</> : <span className="text-muted">Not published</span>}</td>
                <td className={td}>{x.profileUrl ? <Ext href={x.profileUrl}>profile</Ext> : x.contactPageUrl ? <Ext href={x.contactPageUrl}>contact page</Ext> : "—"}</td>
                <td className={td}>{x.source.startsWith("http") ? <Ext href={x.source} /> : x.source}</td>
                <td className={td}><Badge tone={x.verification === "verified" ? "green" : "orange"}>{x.verification}</Badge></td>
              </tr>
            ))}
          </Table>
        ) : (
          <div className="p-4"><Empty>No decision-makers found yet. Contacts are only taken from company-published pages; email addresses are never guessed.</Empty></div>
        )}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Competitor intelligence">
          {p.competitors[0] ? (
            <div className="space-y-2 text-[13px]">
              <div className="flex gap-1.5"><Prov p={p.competitors[0].generatedBy === "demo" ? "demo" : "ai_interpretation"} /><span className="text-[12px] text-muted">{fmtDate(p.competitors[0].createdAt)}</span></div>
              <ul className="space-y-1">{p.competitors[0].competitors.map((x) => <li key={x.name}><b>{x.name}</b> {x.url && <Ext href={x.url} />} {x.usesAnimation !== undefined && <Badge>{x.usesAnimation ? "uses animation" : "no animation seen"}</Badge>} <span className="text-muted">{x.notes}</span></li>)}</ul>
              {p.competitors[0].weaknesses.length > 0 && <div><span className="text-muted">Gaps:</span> {p.competitors[0].weaknesses.join("; ")}</div>}
              {p.competitors[0].recommendations.length > 0 && <div><span className="text-muted">How animation differentiates:</span> {p.competitors[0].recommendations.join("; ")}</div>}
            </div>
          ) : (
            <Empty>No competitor report. Requires the Claude API.</Empty>
          )}
        </Card>
        <Card title="Portfolio matches">
          {c.portfolioMatches?.length ? (
            <ul className="space-y-2 text-[13px]">
              {c.portfolioMatches.map((m) => {
                const pr = portfolio.find((x) => x.id === m.projectId);
                return (
                  <li key={m.projectId} className="flex gap-3">
                    {pr?.thumbnailUrl ? <img src={pr.thumbnailUrl} alt="" className="h-12 w-20 shrink-0 rounded object-cover" /> : <div className="h-12 w-20 shrink-0 rounded bg-slate-100" />}
                    <div className="min-w-0">
                      <div className="font-medium">{pr?.title ?? "Removed project"} {pr && <Badge tone={pr.kind === "commissioned" ? "green" : "slate"}>{pr.kind}</Badge>} <DemoTag demo={pr?.demo} /></div>
                      <div className="text-[12px] text-muted">{m.why.join(" · ")}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty>No matches yet. Add projects to the Portfolio Library, then “Match portfolio”.</Empty>
          )}
        </Card>
      </div>

      <Card title={`Creative concepts (${p.concepts.length})`} className="mt-4">
        {p.concepts.length ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            {p.concepts.slice(0, 6).map((k) => (
              <div key={k.id} className="rounded-lg border border-line p-3 text-[13px]">
                <div className="flex items-start justify-between gap-2"><b>{k.title}</b><Prov p={k.demo ? "demo" : k.generatedBy === "ai" ? "ai_interpretation" : "estimate"} /></div>
                <p className="mt-1 leading-relaxed">{k.storyline}</p>
                <div className="mt-2 space-y-0.5 text-[12px] text-muted">
                  <div>Style: {k.animationStyle} · {k.episodes} × {k.episodeSeconds}s</div>
                  <div>Audience: {k.targetAudience}</div>
                  <div>Objective: {k.marketingObjective}</div>
                  <div>Distribution: {k.distribution}</div>
                  <div>Budget: {usd(k.budgetUsd)} (estimate)</div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty>No concepts yet.</Empty>
        )}
        {p.concepts.length > 0 && <Link href={`/creative?company=${c.id}`} className="mt-2 inline-block text-[12.5px] text-blue-600 hover:underline">Open in Creative Campaign Laboratory →</Link>}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Proposals" dense>
          {p.proposals.length ? (
            <ul className="divide-y divide-line text-[13px]">
              {p.proposals.map((x) => (
                <li key={x.id}><Link href={`/proposals/${x.id}`} className="flex items-center gap-2 px-4 py-2.5 hover:bg-slate-50"><span className="flex-1">{x.title}</span><span className="num">{usd(x.priceUsd)}</span><Badge tone={x.status === "draft" ? "amber" : x.status === "accepted" ? "green" : "blue"}>{x.status}</Badge></Link></li>
              ))}
            </ul>
          ) : <div className="p-4"><Empty>No proposals.</Empty></div>}
        </Card>
        <Card title="Outreach" dense>
          {p.outreach.length ? (
            <ul className="divide-y divide-line text-[13px]">
              {p.outreach.map((o) => (
                <li key={o.id}><Link href={`/outreach?company=${c.id}`} className="flex items-center gap-2 px-4 py-2.5 hover:bg-slate-50"><span className="flex-1 truncate">{o.subject ?? o.body.slice(0, 60)}</span><Badge>{o.channel}</Badge><Badge>{o.variant}</Badge><Badge tone={o.status === "sent" ? "green" : o.status === "blocked" || o.status === "rejected" ? "red" : o.status === "approved" ? "blue" : "amber"}>{o.status}</Badge></Link></li>
              ))}
            </ul>
          ) : <div className="p-4"><Empty>No outreach drafted.</Empty></div>}
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Communication history" action={<Disclosure label="Log">
          <RecordForm url="/api/records/communication_history" extra={{ companyId: c.id }} fields={[
            { name: "direction", label: "Direction", type: "select", required: true, options: [{ value: "inbound", label: "Inbound (they wrote)" }, { value: "outbound", label: "Outbound" }, { value: "note", label: "Note" }] },
            { name: "channel", label: "Channel", type: "select", required: true, options: ["email", "linkedin", "contact_form", "social", "phone", "meeting", "other"].map((v) => ({ value: v, label: v })) },
            { name: "outcome", label: "Outcome", type: "select", options: [{ value: "responded", label: "Responded (stops automated follow-ups)" }, { value: "meeting", label: "Meeting booked" }, { value: "declined", label: "Declined (stops outreach)" }, { value: "unsubscribed", label: "Unsubscribed (suppresses)" }, { value: "bounced", label: "Bounced" }, { value: "sent", label: "Sent" }, { value: "note", label: "Note" }] },
            { name: "summary", label: "Summary", type: "textarea", required: true },
          ]} />
        </Disclosure>}>
          {p.comms.length ? (
            <ul className="space-y-2 text-[13px]">
              {p.comms.map((m) => (
                <li key={m.id} className="flex gap-3"><span className="num w-24 shrink-0 text-[12px] text-muted">{fmtTime(m.at)}</span><span><Badge>{m.direction}</Badge> <Badge>{m.channel}</Badge> {m.outcome && <Badge tone={m.outcome === "responded" || m.outcome === "meeting" ? "green" : m.outcome === "declined" || m.outcome === "unsubscribed" ? "red" : "slate"}>{m.outcome}</Badge>} {m.summary}</span></li>
              ))}
            </ul>
          ) : <Empty>No communication logged.</Empty>}
        </Card>
        <Card title="Pipeline & follow-ups">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-muted">Move stage:</span>
            <StageMover id={c.id} current={c.stage} />
          </div>
          {p.pipeline?.history.length ? <div className="mb-3 text-[12px] text-muted">History: {p.pipeline.history.map((h) => `${STAGE_LABEL[h.stage]} (${h.at.slice(0, 10)})`).join(" → ")}</div> : null}
          {p.followUps.length ? (
            <ul className="space-y-1.5 text-[13px]">
              {p.followUps.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center gap-2">
                  <span className="num w-24 text-[12px] text-muted">{fmtDate(f.dueAt)}</span>
                  <Badge tone={f.status === "scheduled" ? "blue" : f.status === "done" ? "green" : "slate"}>{f.status}</Badge>
                  <span className="flex-1">{f.note}{f.cancelReason && <span className="text-muted"> — {f.cancelReason}</span>}</span>
                  {f.status === "scheduled" && <ActionButton url={`/api/records/follow_ups/${f.id}`} method="PATCH" data={{ status: "done" }} className="!px-2 !py-0.5 !text-[12px]">Done</ActionButton>}
                </li>
              ))}
            </ul>
          ) : <Empty>No follow-ups.</Empty>}
        </Card>
      </div>

      {(p.contracts.length > 0 || p.production.length > 0) && (
        <Card title="Contracts, payments & production" className="mt-4">
          <ul className="space-y-1 text-[13px]">
            {p.contracts.map((k) => <li key={k.id}><b>{k.title}</b> — {usd(k.valueUsd)} signed {k.signedOn} <Badge>{k.status}</Badge> · paid {usd(p.payments.filter((x) => x.contractId === k.id).reduce((s, x) => s + x.amountUsd, 0))}</li>)}
            {p.production.map((x) => <li key={x.id}>Production: {x.title} · {x.episodes} episodes · <Badge>{x.status}</Badge> {x.dueOn && `due ${x.dueOn}`}</li>)}
          </ul>
        </Card>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title={`Research sources (${p.sources.length})`}>
          {p.sources.length ? (
            <ul className="space-y-1 text-[12.5px]">
              {p.sources.slice(0, 40).map((s) => <li key={s.id} className="flex gap-2"><Badge>{s.kind.replace("_", " ")}</Badge><span className="min-w-0 flex-1 truncate"><Ext href={s.url}>{s.title || s.url}</Ext></span><span className="text-muted">{s.agentId}</span></li>)}
            </ul>
          ) : <Empty>No sources recorded.</Empty>}
        </Card>
        <Card title="Edit company">
          <RecordForm url={`/api/companies/${c.id}`} method="PATCH" resetOnDone={false} fields={[
            { name: "name", label: "Name", default: c.name }, { name: "website", label: "Website", default: c.website },
            { name: "industry", label: "Industry", type: "select", default: c.industry, options: industries.map((i) => ({ value: i.name, label: i.name })) },
            { name: "country", label: "Country", default: c.country }, { name: "state", label: "State", default: c.state }, { name: "city", label: "City", default: c.city },
            { name: "sizeVerified", label: "Verified size", default: c.sizeVerified, placeholder: "11-50" }, { name: "sizeSource", label: "Size source URL", type: "url", default: c.sizeSource },
            { name: "notes", label: "Notes", type: "textarea", default: c.notes },
          ]} />
          <div className="mt-4 border-t border-line pt-3">
            <ActionButton url={`/api/companies/${c.id}`} method="DELETE" tone="danger" confirm={`Permanently delete ${c.name} and all its research, contacts, drafts and history?`} navigate="/companies">Delete company & all data</ActionButton>
          </div>
        </Card>
      </div>
    </>
  );
}

function Item({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11.5px] font-medium uppercase tracking-wide text-muted">{k}</dt>
      <dd className="mt-0.5 leading-relaxed">{children}</dd>
    </div>
  );
}
function Missing({ what = "Not found" }: { what?: string }) {
  return <span className="text-muted italic">{what}</span>;
}
