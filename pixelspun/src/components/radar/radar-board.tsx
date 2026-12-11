"use client";
import { When, utc } from "./when";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowDownUp, ChevronDown, ChevronUp, Plus, Search } from "lucide-react";
import { api, errText } from "../api";
import { Badge, Button, Card, CardHeader, cn, Empty, Input, Label, PageHeader, Select } from "../ui";
import { usd } from "@/lib/format";
import { CAMPAIGN_STATUSES, CATEGORIES, PLATFORMS, type Campaign } from "@/lib/db/types";
import { CampaignForm } from "./campaign-form";
import { ActivateButton, complianceTone, complOf, qualOf, StatusBadge, STATUS_HELP } from "./shared";

type SortKey = "score" | "rate" | "expiry" | "created";

export function RadarBoard({ campaigns, humanApproved, pendingReview, canEdit }: { campaigns: Campaign[]; humanApproved: string[]; pendingReview: Record<string, string>; canEdit: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(campaigns.length === 0 && canEdit);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [platform, setPlatform] = useState("");
  const [sort, setSort] = useState<SortKey>("score");
  const [desc, setDesc] = useState(true);
  const approved = useMemo(() => new Set(humanApproved), [humanApproved]);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    const f = campaigns.filter((c) => (!status || c.status === status) && (!category || c.category === category) && (!platform || c.platforms.includes(platform as never)) && (!t || `${c.name} ${c.advertiser}`.toLowerCase().includes(t)));
    const key = (c: Campaign): number => {
      if (sort === "score") return qualOf(c)?.profitability_score ?? -1;
      if (sort === "rate") return c.rate_per_1k_usd;
      if (sort === "expiry") return c.expires_at ? Date.parse(c.expires_at) : desc ? -Infinity : Infinity;
      return Date.parse(c.created_at);
    };
    return [...f].sort((a, b) => (desc ? key(b) - key(a) : key(a) - key(b)));
  }, [campaigns, q, status, category, platform, sort, desc]);

  async function create(payload: Record<string, unknown>) {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ campaign: Campaign }>("/api/campaigns", { method: "POST", json: payload });
      setOpen(false);
      router.push(`/radar/${r.campaign.id}`);
      router.refresh();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }
  const counts = Object.fromEntries(CAMPAIGN_STATUSES.map((s) => [s, campaigns.filter((c) => c.status === s).length]));
  const th = (k: SortKey, label: string) => (
    <button className={cn("inline-flex items-center gap-1 uppercase", sort === k && "text-accent")} onClick={() => (sort === k ? setDesc(!desc) : (setSort(k), setDesc(true)))}>
      {label} {sort === k ? (desc ? <ChevronDown size={11} /> : <ChevronUp size={11} />) : <ArrowDownUp size={10} />}
    </button>
  );

  return (
    <div>
      <PageHeader n="02" title="Campaign Radar" sub="Campaigns you are authorized to clip for. Rex parses terms, Penny predicts profitability, Lex checks compliance; you activate."
        action={canEdit && <Button variant="primary" onClick={() => setOpen(!open)}><Plus size={15} /> Import campaign</Button>} />

      {open && (
        <Card className="mb-4">
          <CardHeader title="Import campaign" sub={<>Whop Content Rewards has no supported public API, so campaigns are imported manually from the official campaign page. Nothing is scraped. Paste the terms and fill in what you see.</>} />
          <div className="p-4">
            <CampaignForm submitLabel="Import & queue checks" busy={busy} onSubmit={create} />
            {err && <p role="alert" className="mt-3 whitespace-pre-line rounded-lg border border-err/40 bg-err/10 p-2 text-xs text-err">{err}</p>}
          </div>
        </Card>
      )}

      <div className="mb-3 flex flex-wrap gap-1.5" aria-label="Campaign states">
        {CAMPAIGN_STATUSES.map((s) => (
          <button key={s} title={STATUS_HELP[s]} onClick={() => setStatus(status === s ? "" : s)} className={cn("rounded-md border px-2 py-1 text-[10px] font-semibold tracking-wider", status === s ? "border-accent text-accent" : "border-line text-muted")}>
            {s.replace("_", " ")} <span className="num">{counts[s]}</span>
          </button>
        ))}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label className="relative col-span-2 sm:col-span-1">
          <Search size={14} className="absolute left-3 top-3 text-muted" aria-hidden />
          <Input aria-label="Search" className="pl-8" placeholder="Search name or advertiser" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select>
        <Select aria-label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value)}><option value="">All platforms</option>{PLATFORMS.map((c) => <option key={c}>{c}</option>)}</Select>
        <Select aria-label="Sort" className="sm:hidden" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
          <option value="score">Sort: score</option><option value="rate">Sort: rate</option><option value="expiry">Sort: expiry</option><option value="created">Sort: newest</option>
        </Select>
      </div>

      {rows.length === 0 ? (
        <Empty title={campaigns.length ? "No campaigns match these filters" : "No campaigns yet"}>
          {campaigns.length ? "Clear filters to see all campaigns." : "Import a campaign from its official page to start the workflow."}
        </Empty>
      ) : (
        <>
          {/* mobile / tablet cards */}
          <div className="grid gap-3 md:grid-cols-2 xl:hidden">
            {rows.map((c) => {
              const ql = qualOf(c);
              const cp = complOf(c);
              return (
                <Card key={c.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/radar/${c.id}`} className="block truncate font-semibold hover:text-accent">{c.name}</Link>
                      <div className="truncate text-xs text-muted">{c.advertiser || "—"} · {c.category} · {c.platforms.join(", ") || "platforms not set"}</div>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                  <dl className="num mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div><dt className="text-muted">Rate/1k</dt><dd>{usd(c.rate_per_1k_usd)}</dd></div>
                    <div><dt className="text-muted">Remaining</dt><dd>{usd(c.remaining_budget_usd, 0)}</dd></div>
                    <div><dt className="text-muted">Expires</dt><dd>{c.expires_at?.slice(0, 10) ?? "—"}</dd></div>
                    <div><dt className="text-muted">Score</dt><dd>{ql ? ql.profitability_score : "…"}</dd></div>
                    <div><dt className="text-muted">Net/clip</dt><dd>{ql ? usd(ql.expected_net_per_clip_usd) : "…"}</dd></div>
                    <div><dt className="text-muted">Compliance</dt><dd><Badge tone={complianceTone(cp?.result)}>{cp?.result ?? "pending"}</Badge></dd></div>
                  </dl>
                  <div className="mt-1 text-[10px] text-muted">{ql && <Label kind="prediction" />} Terms verified {<When iso={c.last_verified_at} />}</div>
                  <div className="mt-3 flex flex-wrap items-start gap-2">
                    {canEdit && <ActivateButton c={c} humanApproved={approved.has(c.id)} size="sm" />}
                    {pendingReview[c.id] && <Link href="/approvals"><Button size="sm" variant="warn">Review compliance</Button></Link>}
                    <Link href={`/radar/${c.id}`}><Button size="sm" variant="ghost">Details</Button></Link>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* desktop table */}
          <Card className="hidden xl:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-[10px] tracking-wider text-muted">
                  <tr className="[&>th]:border-b [&>th]:border-line [&>th]:px-3 [&>th]:py-2 [&>th]:font-semibold">
                    <th>CAMPAIGN</th><th>CATEGORY</th><th>PLATFORMS</th><th>{th("rate", "Rate/1k")}</th><th>REMAINING</th><th>{th("expiry", "Expires")}</th><th>STATUS</th>
                    <th>{th("score", "Score")} <Label kind="prediction" /></th><th>NET/CLIP</th><th>COMPLIANCE</th><th>{th("created", "Verified")}</th><th></th>
                  </tr>
                </thead>
                <tbody className="[&_td]:border-b [&_td]:border-line/50 [&_td]:px-3 [&_td]:py-2">
                  {rows.map((c) => {
                    const ql = qualOf(c);
                    const cp = complOf(c);
                    return (
                      <tr key={c.id} className="hover:bg-panel-2/60">
                        <td className="max-w-[240px]"><Link href={`/radar/${c.id}`} className="block truncate font-medium hover:text-accent">{c.name}</Link><div className="truncate text-xs text-muted">{c.advertiser || "—"}</div></td>
                        <td className="text-xs">{c.category}</td>
                        <td className="text-xs">{c.platforms.join(", ") || "—"}</td>
                        <td className="num">{usd(c.rate_per_1k_usd)}</td>
                        <td className="num">{usd(c.remaining_budget_usd, 0)}</td>
                        <td className="num text-xs">{c.expires_at?.slice(0, 10) ?? "—"}</td>
                        <td><StatusBadge status={c.status} /></td>
                        <td className="num">{ql ? ql.profitability_score : "…"}</td>
                        <td className={cn("num", ql && ql.expected_net_per_clip_usd < 0 && "text-err")}>{ql ? usd(ql.expected_net_per_clip_usd) : "…"}</td>
                        <td><Badge tone={complianceTone(cp?.result)}>{cp?.result ?? "pending"}</Badge>{pendingReview[c.id] && <Link className="ml-1 text-[10px] text-warn" href="/approvals">review</Link>}</td>
                        <td className="text-xs text-muted">{<When iso={c.last_verified_at} />}</td>
                        <td>{canEdit && <ActivateButton c={c} humanApproved={approved.has(c.id)} size="sm" />}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
