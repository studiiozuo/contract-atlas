"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, Ban, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { CompanyStatus } from "@sp/db";
import { COMPANY_STATUSES } from "@sp/db/types";
import { continueLeads, deleteLeads, setLeadStatus, suppressLeads, type ActionResult } from "@/app/actions";
import { Confirm } from "@/components/confirm";
import { Empty } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { LeadRow } from "@/lib/data";
import { fmtAgo } from "@/lib/format";
import { COMPANY_LOOK, CompanyStatusBadge } from "@/lib/status";
import { cn } from "@/lib/utils";

type SortKey = "name" | "status" | "score" | "industry" | "location" | "createdAt";
const STATUS_ORDER = Object.fromEntries(COMPANY_STATUSES.map((s, i) => [s, i])) as Record<CompanyStatus, number>;
const ALL = "__all";

export function ScoreCell({ score }: { score: number | null }) {
  if (score === null) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="tabular w-6 text-right font-medium">{score}</span>
      <span aria-hidden className="h-1.5 w-12 overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-full bg-signal" style={{ width: `${score}%` }} />
      </span>
    </span>
  );
}

export function LeadsTable({ leads, initialStatus, initialQuery }: { leads: LeadRow[]; initialStatus?: CompanyStatus; initialQuery: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(initialQuery);
  const [status, setStatus] = useState<string>(initialStatus ?? ALL);
  const [industry, setIndustry] = useState<string>(ALL);
  const [minScore, setMinScore] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "createdAt", dir: -1 });
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const industries = useMemo(() => [...new Set(leads.map((l) => l.industry).filter((x): x is string => !!x))].sort(), [leads]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const min = Number(minScore) || 0;
    const out = leads.filter((l) =>
      (status === ALL || l.status === status) &&
      (industry === ALL || l.industry === industry) &&
      (!min || (l.score ?? -1) >= min) &&
      (!needle || [l.name, l.domain, l.location, l.contact?.name, l.contact?.email].some((v) => v?.toLowerCase().includes(needle))),
    );
    const val = (l: LeadRow): string | number => {
      switch (sort.key) {
        case "status": return STATUS_ORDER[l.status];
        case "score": return l.score ?? -1;
        case "createdAt": return l.createdAt;
        default: return (l[sort.key] ?? "").toLowerCase();
      }
    };
    return out.sort((a, b) => (val(a) < val(b) ? -sort.dir : val(a) > val(b) ? sort.dir : 0));
  }, [leads, q, status, industry, minScore, sort]);

  const visibleSelected = rows.filter((r) => selected.has(r.id));
  const allChecked = rows.length > 0 && visibleSelected.length === rows.length;
  const ids = visibleSelected.map((r) => r.id);

  function run(fn: () => Promise<ActionResult>) {
    start(async () => {
      const r = await fn();
      if (r.ok) {
        toast.success(r.message);
        setSelected(new Set());
        router.refresh();
      } else toast.error(r.error);
    });
  }

  const Th = ({ k, children, className }: { k: SortKey; children: React.ReactNode; className?: string }) => (
    <th scope="col" aria-sort={sort.key === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={cn("px-3 py-2 font-medium", className)}>
      <button
        type="button"
        className="inline-flex items-center gap-1 hover:text-foreground"
        onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : k === "score" || k === "createdAt" ? -1 : 1 }))}
      >
        {children}
        {sort.key === k ? (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ArrowUpDown className="size-3 opacity-40" />}
      </button>
    </th>
  );

  return (
    <div className="rounded-lg border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <Input aria-label="Search" placeholder="Search name, domain, contact…" value={q} onChange={(e) => setQ(e.target.value)} className="h-8 w-full sm:w-64" />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger size="sm" aria-label="Status" className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {COMPANY_STATUSES.map((s) => <SelectItem key={s} value={s}>{COMPANY_LOOK[s].label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={industry} onValueChange={setIndustry}>
          <SelectTrigger size="sm" aria-label="Industry" className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All industries</SelectItem>
            {industries.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input aria-label="Minimum score" type="number" min={0} max={100} placeholder="Min score" value={minScore} onChange={(e) => setMinScore(e.target.value)} className="h-8 w-28" />
        <span className="ml-auto text-xs text-muted-foreground tabular">{rows.length} shown</span>
      </div>

      {visibleSelected.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-signal-soft px-3 py-2 text-sm" role="region" aria-label="Bulk actions">
          <span className="font-medium tabular">{visibleSelected.length} selected</span>
          <Select value="" onValueChange={(s) => run(() => setLeadStatus(ids, s as CompanyStatus))} disabled={pending}>
            <SelectTrigger size="sm" className="w-40 bg-card"><SelectValue placeholder="Set status…" /></SelectTrigger>
            <SelectContent>
              {COMPANY_STATUSES.map((s) => <SelectItem key={s} value={s}>{COMPANY_LOOK[s].label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" className="bg-card" disabled={pending || ids.length > 100} onClick={() => run(() => continueLeads(ids))}>
            <Play aria-hidden /> Research, score &amp; draft
          </Button>
          <Confirm
            title={`Suppress ${ids.length} domain${ids.length === 1 ? "" : "s"}?`}
            description="Their domains go on the suppression list, unsent emails are withdrawn and the leads are disqualified. They will never be emailed."
            confirmLabel="Suppress"
            onConfirm={() => run(() => suppressLeads(ids))}
            trigger={<Button size="sm" variant="outline" className="bg-card" disabled={pending}><Ban aria-hidden /> Suppress</Button>}
          />
          <Confirm
            title={`Delete ${ids.length} lead${ids.length === 1 ? "" : "s"}?`}
            description="This erases the companies, contacts, research, scores, emails and timelines. It can't be undone."
            confirmLabel="Delete"
            destructive
            onConfirm={() => run(() => deleteLeads(ids))}
            trigger={<Button size="sm" variant="destructive" disabled={pending}><Trash2 aria-hidden /> Delete</Button>}
          />
          <button type="button" className="ml-auto text-xs text-muted-foreground hover:text-foreground" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="w-10 px-3 py-2">
                <Checkbox
                  aria-label="Select all shown"
                  checked={allChecked ? true : visibleSelected.length ? "indeterminate" : false}
                  onCheckedChange={(c) => setSelected(c === true ? new Set(rows.map((r) => r.id)) : new Set())}
                />
              </th>
              <Th k="name">Company</Th>
              <Th k="status">Status</Th>
              <Th k="score">Score</Th>
              <Th k="industry">Industry</Th>
              <Th k="location" className="hidden lg:table-cell">Location</Th>
              <th className="hidden px-3 py-2 font-medium xl:table-cell">Contact</th>
              <Th k="createdAt" className="text-right">Added</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.id} className={cn("border-b last:border-0 hover:bg-muted/50", selected.has(l.id) && "bg-muted/60")}>
                <td className="px-3 py-2">
                  <Checkbox
                    aria-label={`Select ${l.name}`}
                    checked={selected.has(l.id)}
                    onCheckedChange={(c) => setSelected((s) => {
                      const n = new Set(s);
                      if (c === true) n.add(l.id); else n.delete(l.id);
                      return n;
                    })}
                  />
                </td>
                <td className="max-w-64 px-3 py-2">
                  <Link href={`/leads/${l.id}`} className="font-medium hover:underline">{l.name}</Link>
                  <div className="truncate text-xs text-muted-foreground">{l.domain ?? "no website"}</div>
                </td>
                <td className="px-3 py-2">
                  <CompanyStatusBadge status={l.status} />
                  {l.statusReason && <div className="mt-0.5 max-w-48 truncate text-xs text-muted-foreground" title={l.statusReason}>{l.statusReason}</div>}
                </td>
                <td className="px-3 py-2"><ScoreCell score={l.score} /></td>
                <td className="px-3 py-2">{l.industry ?? "—"}</td>
                <td className="hidden px-3 py-2 lg:table-cell">{l.location ?? "—"}</td>
                <td className="hidden max-w-56 px-3 py-2 xl:table-cell">
                  {l.contact ? (
                    <>
                      <div className="truncate">{l.contact.name ?? l.contact.email}</div>
                      <div className="truncate text-xs text-muted-foreground">{l.contact.role ?? l.contact.email}</div>
                    </>
                  ) : <span className="text-muted-foreground">—</span>}
                </td>
                <td className="px-3 py-2 text-right text-xs whitespace-nowrap text-muted-foreground">{fmtAgo(l.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <Empty>No leads match these filters.</Empty>}
      </div>
    </div>
  );
}
