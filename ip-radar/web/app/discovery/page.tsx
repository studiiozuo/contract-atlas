"use client";
import { Pause, Play, Plus, Radar as RadarIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { RadarLegend, RadarScope, type RadarPoint } from "@/components/RadarScope";
import { Btn, Card, ErrorNote, Field, inputCls, Loading, Page, StatusBadge, StoryLink, Table, Tabs } from "@/components/ui";
import { api, fmtYear, timeAgo, useApi } from "@/lib/api";
import { useEvents } from "@/lib/events";

type RadarResp = {
  points: RadarPoint[];
  categories: string[];
  scanner: { paused?: boolean; sources: string[]; categories: string[]; max_new_per_scan: number; last_scan_at?: string | null; interval_hours?: number; enabled?: boolean };
};

export default function Discovery() {
  const { data, error, loading } = useApi<RadarResp>("/api/radar");
  const tasks = useApi<{ items: { status: string; type: string }[] }>("/api/tasks?status=queued,running&limit=50");
  const { events, toast } = useEvents();
  const [filter, setFilter] = useState<Set<string>>(new Set());
  const [view, setView] = useState<"radar" | "list">("radar");
  const [cats, setCats] = useState<string[]>([]);
  const [limit, setLimit] = useState(12);
  const [gid, setGid] = useState("");
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const seen = useRef<number>(0);

  // Ping stories discovered while the page is open.
  useEffect(() => {
    const newOnes = events.filter((e) => e.id > seen.current && e.type === "story.discovered").map((e) => Number(e.data?.story_id));
    if (events.length) seen.current = Math.max(seen.current, events[0].id);
    if (newOnes.length) {
      setFresh((f) => new Set([...f, ...newOnes]));
      setTimeout(() => setFresh((f) => new Set([...f].filter((x) => !newOnes.includes(x)))), 7000);
    }
  }, [events]);

  const scanning = (tasks.data?.items ?? []).some((t) => t.type === "scan");
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of data?.points ?? []) c[p.status] = (c[p.status] ?? 0) + 1;
    return c;
  }, [data]);
  const recent = useMemo(() => [...(data?.points ?? [])].sort((a, b) => b.discovered_at.localeCompare(a.discovered_at)), [data]);
  const history = useApi<{ items: typeof events }>("/api/activity?agent=A01&limit=40");
  const scanEvents = useMemo(() => {
    const live = events.filter((e) => e.agent === "A01" || e.type.startsWith("scan") || e.type === "story.discovered");
    const seenIds = new Set(live.map((e) => e.id));
    return [...live, ...(history.data?.items ?? []).filter((e) => !seenIds.has(e.id))].sort((a, b) => b.id - a.id).slice(0, 40);
  }, [events, history.data]);

  const toggle = (s: string) =>
    setFilter((f) => {
      const n = new Set(f);
      if (n.has(s)) n.delete(s);
      else n.add(s);
      return n;
    });

  return (
    <Page
      title="Discovery Radar"
      subtitle="Each blip is a real catalog record. Angle = category, distance from centre = 100 − opportunity score (best near the centre; unscored on the rim). Shape and colour = copyright status."
      actions={
        data?.scanner?.paused ? (
          <Btn icon={<Play size={14} />} onClick={() => api.post("/api/scan/resume")} success="Scanner resumed">Resume</Btn>
        ) : (
          <Btn icon={<Pause size={14} />} onClick={() => api.post("/api/scan/pause")} success="Scanner paused; queued scans cancelled">Pause</Btn>
        )
      }
    >
      <ErrorNote error={error} />
      {loading && !data ? <Loading /> : data && (
        <div className="grid gap-3 xl:grid-cols-[1fr_380px]">
          <Card
            title={
              <span className="flex items-center gap-2">
                {scanning ? <span className="h-2 w-2 animate-pulse rounded-full bg-radar" /> : <span className="h-2 w-2 rounded-full bg-ink-3" />}
                {scanning ? "Scanning…" : data.scanner.paused ? "Scanner paused" : "Idle"} · {data.points.length} records
              </span>
            }
            actions={<Tabs value={view} onChange={setView} options={[{ value: "radar", label: "Radar" }, { value: "list", label: "Table" }]} />}
          >
            <div className="mb-3"><RadarLegend counts={counts} filter={filter} toggle={toggle} /></div>
            {view === "radar" ? (
              data.points.length ? (
                <RadarScope points={data.points} categories={data.categories} scanning={scanning} fresh={fresh} filter={filter} />
              ) : (
                <p className="py-16 text-center text-sm text-ink-2">No records yet. Start a scan.</p>
              )
            ) : (
              <div className="max-h-[620px] overflow-auto">
                <Table>
                  <thead><tr><th>Story</th><th>Status</th><th>Score</th><th>Published</th><th>Category</th><th>Discovered</th></tr></thead>
                  <tbody>
                    {recent.filter((p) => filter.size === 0 || filter.has(p.status)).map((p) => (
                      <tr key={p.id}>
                        <td><StoryLink id={p.id} title={p.title} demo={p.is_demo} /></td>
                        <td><StatusBadge status={p.status} compact /></td>
                        <td className="tabular">{p.score?.toFixed(1) ?? "—"}</td>
                        <td>{fmtYear(p.year)}</td>
                        <td className="text-ink-2">{p.category}</td>
                        <td className="text-ink-3">{timeAgo(p.discovered_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            )}
          </Card>

          <div className="flex flex-col gap-3">
            <Card title="Scan controls">
              <div className="space-y-3">
                <Field label={`Categories (${cats.length ? cats.length + " selected" : "default rotation"})`}>
                  <div className="flex max-h-40 flex-wrap gap-1 overflow-y-auto">
                    {data.categories.map((c) => (
                      <button
                        key={c}
                        onClick={() => setCats((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]))}
                        className={`rounded border px-1.5 py-0.5 text-[11px] ${cats.includes(c) ? "border-radar/60 bg-radar/10 text-radar" : "border-line text-ink-2"}`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </Field>
                <Field label={`New stories this scan (max ${data.scanner.max_new_per_scan})`}>
                  <input type="number" min={1} max={data.scanner.max_new_per_scan} value={limit} onChange={(e) => setLimit(Number(e.target.value))} className={inputCls} />
                </Field>
                <Btn
                  variant="primary" icon={<RadarIcon size={14} />} disabled={data.scanner.paused}
                  onClick={() => api.post("/api/scan", { categories: cats, limit })}
                  success="Scan queued. Blips appear as the IP Scout ingests records."
                >
                  Start scan
                </Btn>
                <p className="text-[11px] text-ink-3">
                  Sources: {data.scanner.sources.join(", ")}. Automatic scan every {data.scanner.interval_hours ?? 24}h while the worker runs{data.scanner.enabled === false ? " (disabled)" : ""}; last scan {timeAgo(data.scanner.last_scan_at)}.
                  Existing records are deduplicated by edition ID and author+title key.
                </p>
              </div>
            </Card>
            <Card title="Add a specific work">
              <form
                className="flex gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    const r = await api.post<{ story_id: number; created: boolean }>("/api/stories", { gutenberg_id: Number(gid) });
                    toast("ok", r.created ? `Added story #${r.story_id}; research queued.` : `Already tracked as story #${r.story_id}.`);
                    setGid("");
                  } catch (err) {
                    toast("error", (err as Error).message);
                  }
                }}
              >
                <input value={gid} onChange={(e) => setGid(e.target.value.replace(/\D/g, ""))} placeholder="Project Gutenberg ebook #, e.g. 84" className={inputCls + " flex-1"} />
                <Btn type="submit" icon={<Plus size={14} />} disabled={!gid}>Add</Btn>
              </form>
            </Card>
            <Card title="Discovery feed">
              <ul className="max-h-[360px] space-y-1.5 overflow-y-auto text-[12px]">
                {scanEvents.length === 0 && <li className="text-ink-3">Waiting for scanner events…</li>}
                {scanEvents.map((e) => (
                  <li key={e.id} className="flex gap-2">
                    <span className="w-14 shrink-0 text-ink-3">{timeAgo(e.ts)}</span>
                    <span className={e.level === "error" ? "text-[#ff9a9a]" : "text-ink-2"}>{e.message}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}
    </Page>
  );
}
