"use client";
import { CalendarClock } from "lucide-react";
import { Card, Disclaimer, ErrorNote, Loading, Page, Stat, StatusBadge, StoryLink, Table, Tag } from "@/components/ui";
import { fmtYear, timeAgo, useApi } from "@/lib/api";
import type { Story } from "@/lib/types";

type Resp = {
  as_of: string; us_cutoff_year: number; next_public_domain_day: string; entering_next: number;
  counts: Record<string, number>;
  review_queue: Story[]; restricted: Story[]; upcoming: Story[];
  recent_findings: { id: number; story_id: number; title: string; jurisdiction: string; status: string; confidence: string; determined_by: string; human_reviewed: boolean; created_at: string }[];
  overrides: { story_id: number; decision: string; reason: string; at: string }[];
  jurisdictions: Record<string, { name: string; summary: string; url: string }>;
  watchlist: { match: string; kind: string; severity: string; note: string }[];
  references: { name: string; url: string }[];
  disclaimer: string;
};

function StoryRows({ rows, empty }: { rows: Story[]; empty: string }) {
  if (!rows.length) return <p className="p-4 text-[13px] text-ink-2">{empty}</p>;
  return (
    <Table>
      <thead><tr><th>Story</th><th>Status</th><th>Published</th><th>Author died</th><th>Note</th></tr></thead>
      <tbody>
        {rows.map((s) => (
          <tr key={s.id}>
            <td><StoryLink id={s.id} title={s.title} demo={s.is_demo} /><div className="text-[11px] text-ink-3">{s.author}</div></td>
            <td><StatusBadge status={s.copyright_status} confidence={s.copyright_confidence} compact /></td>
            <td className="tabular">{fmtYear(s.pub_year)}</td>
            <td className="tabular">{fmtYear(s.author_death)}</td>
            <td className="max-w-[360px] text-[12px] text-ink-2">{s.copyright_expires_note ?? ""}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export default function Copyright() {
  const { data, error, loading } = useApi<Resp>("/api/copyright");
  return (
    <Page title="Copyright Intelligence" subtitle="Date-aware research status, the human review queue, restricted works, and upcoming public-domain entries.">
      <ErrorNote error={error} />
      {loading && !data ? <Loading /> : data && (
        <div className="grid gap-3">
          <Disclaimer text={data.disclaimer} />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            <Stat label="As of" value={data.as_of} />
            <Stat label="US cutoff (published ≤)" value={data.us_cutoff_year} hint="Works published in or before this year are PD in the US (95-year term)" tone="radar" />
            <Stat label="Next Public Domain Day" value={data.next_public_domain_day} hint={`${data.entering_next} works enter`} />
            {(["GREEN", "YELLOW", "RED", "GREY"] as const).map((s) => <Stat key={s} label={s} value={data.counts[s] ?? 0} />)}
          </div>
          <div className="grid gap-3 xl:grid-cols-2">
            <Card title={`Human review queue (${data.review_queue.length})`} pad={false}>
              <StoryRows rows={data.review_queue} empty="Nothing waiting for review." />
            </Card>
            <Card title={<span className="flex items-center gap-2"><CalendarClock size={14} className="text-radar" /> Upcoming US public-domain entries (next 5 years)</span>} pad={false}>
              <StoryRows rows={data.upcoming} empty="No tracked works enter in the next 5 years. Add titles from 1931–1935 to watch them." />
            </Card>
          </div>
          <Card title={`Restricted (${data.restricted.length})`} pad={false}>
            <StoryRows rows={data.restricted} empty="No RED records." />
          </Card>
          <div className="grid gap-3 xl:grid-cols-2">
            <Card title="Jurisdiction rules">
              <ul className="space-y-2 text-[12px]">
                {Object.entries(data.jurisdictions).map(([k, v]) => (
                  <li key={k}><span className="font-medium">{k} · {v.name}</span> <a href={v.url} className="text-radar hover:underline" target="_blank" rel="noreferrer">source</a><div className="text-ink-2">{v.summary}</div></li>
                ))}
              </ul>
            </Card>
            <Card title="Known-risk watchlist (trademarks, designs, translations)">
              <ul className="max-h-[420px] space-y-2 overflow-y-auto text-[12px]">
                {data.watchlist.map((w) => (
                  <li key={w.match}>
                    <span className="font-medium">{w.match}</span> <Tag tone={w.severity === "high" ? "warn" : undefined}>{w.kind} · {w.severity}</Tag>
                    <div className="text-ink-2">{w.note}</div>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
          <div className="grid gap-3 xl:grid-cols-3">
            <Card title="Recent findings" className="xl:col-span-2" pad={false}>
              <Table>
                <thead><tr><th>Story</th><th>Jurisdiction</th><th>Status</th><th>By</th><th>When</th></tr></thead>
                <tbody>
                  {data.recent_findings.map((f) => (
                    <tr key={f.id}>
                      <td><StoryLink id={f.story_id} title={f.title} /></td>
                      <td>{f.jurisdiction}</td>
                      <td><StatusBadge status={f.status} confidence={f.confidence} compact /></td>
                      <td className="text-[12px] text-ink-2">{f.determined_by}{f.human_reviewed ? " (human)" : ""}</td>
                      <td className="text-[12px] text-ink-3">{timeAgo(f.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
            <div className="flex flex-col gap-3">
              <Card title="Overrides log">
                {data.overrides.length === 0 ? <p className="text-[12px] text-ink-2">No manual overrides.</p> : (
                  <ul className="space-y-1.5 text-[12px]">
                    {data.overrides.map((o, i) => <li key={i}><StoryLink id={o.story_id} title={`#${o.story_id}`} /> {o.decision} · {timeAgo(o.at)}<div className="text-ink-3">{o.reason}</div></li>)}
                  </ul>
                )}
              </Card>
              <Card title="Research references">
                <ul className="space-y-1 text-[12px]">
                  {data.references.map((r) => <li key={r.url}><a href={r.url} className="text-radar hover:underline" target="_blank" rel="noreferrer">{r.name}</a></li>)}
                </ul>
              </Card>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}
