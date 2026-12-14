"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api, useAction, useApi } from "@/lib/client";
import { Button, Card, CardHeader, Field, Input, PageHeader, Progress, Select, Textarea, StatusBadge, Notice, Empty, Skeleton } from "@/components/ui";
import { DesignCard } from "@/components/design/card";
import { DesignDrawer } from "@/components/design/drawer";
import { useDesignActions } from "@/components/design/actions";
import type { DesignCardData } from "@/components/design/types";
import type { AgentTask, Collection, SupplierProduct, Trend } from "@/lib/types";
import { STYLE_INFO } from "@/lib/art/engine";
import { ago, usd } from "@/lib/format";

type Batch = { id: string; label: string; createdAt: string; total: number; done: number; failed: number; running: number };

function StudioInner() {
  const sp = useSearchParams();
  const [form, setForm] = useState({ count: 6, category: "", style: "", collectionId: "", trendId: sp.get("trend") ?? "", garmentId: "", placement: "", headline: "", prompt: "" });
  const set = (k: keyof typeof form, v: string | number) => setForm((f) => ({ ...f, [k]: v }));
  const trends = useApi<{ trends: Trend[]; categories: { name: string }[] }>("/api/trends");
  const cols = useApi<{ collections: Collection[] }>("/api/collections");
  const garments = useApi<{ garments: SupplierProduct[] }>("/api/garments");
  const fin = useApi<{ budgets: { designsPerDay: number; aiDailyUsd: number }; actual: { aiToday: number }; permissions: { allowAiGeneration: boolean } }>("/api/finance");
  const tasks = useApi<{ batches: Batch[]; tasks: AgentTask[] }>("/api/tasks", { refetchInterval: 2500 });
  const recent = useApi<{ designs: DesignCardData[] }>("/api/designs?limit=12", { refetchInterval: 4000 });
  const me = useApi<{ user: { role: string } | null }>("/api/auth/me");
  const actions = useDesignActions({ role: me.data?.user?.role });
  const [open, setOpen] = useState<string | null>(null);
  const gen = useAction(
    () => api<{ created: string[]; skipped: number }>("/api/designs", { body: { ...form, count: Number(form.count), category: form.category || undefined, style: form.style || undefined, collectionId: form.collectionId || undefined, trendId: form.trendId || undefined, garmentId: form.garmentId || undefined, placement: form.placement || undefined, headline: form.headline || undefined, prompt: form.prompt || undefined } }),
    { success: (r) => `${r.created.length} designs queued${r.skipped ? ` (${r.skipped} skipped: daily limit)` : ""}` },
  );
  const failedTasks = (tasks.data?.tasks ?? []).filter((t) => t.status === "failed" && t.agentId !== "publishing").slice(0, 8);
  const running = (tasks.data?.tasks ?? []).filter((t) => ["running", "pending"].includes(t.status) && ["design_studio", "quality_control", "mockup_studio"].includes(t.agentId)).slice(0, 8);

  return (
    <>
      <PageHeader icon={Sparkles} title="AI Design Studio" sub="Original artwork rendered as transparent 300-DPI PNGs sized to the selected Tapstitch print area, then inspected by Quality Control and mocked up automatically." />
      <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Generate designs" sub={fin.data ? `Daily cap ${fin.data.budgets.designsPerDay} · AI spend ${usd(fin.data.actual.aiToday)} / ${usd(fin.data.budgets.aiDailyUsd, 0)} today` : undefined} />
            <form className="space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); gen.mutate(undefined as never); }}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="How many"><Input type="number" min={1} max={100} value={form.count} onChange={(e) => set("count", e.target.value)} /></Field>
                <Field label="Placement">
                  <Select value={form.placement} onChange={(e) => set("placement", e.target.value)}>
                    <option value="">Style default</option><option value="front">Front</option><option value="back">Back</option><option value="chest">Left chest</option>
                  </Select>
                </Field>
              </div>
              <Field label="Trend (optional)">
                <Select value={form.trendId} onChange={(e) => set("trendId", e.target.value)}>
                  <option value="">—</option>
                  {trends.data?.trends.filter((t) => t.status !== "dismissed").map((t) => <option key={t.id} value={t.id}>{t.title} ({t.total})</option>)}
                </Select>
              </Field>
              <Field label="Category">
                <Select value={form.category} onChange={(e) => set("category", e.target.value)}>
                  <option value="">From trend / collection</option>
                  {trends.data?.categories.map((c) => <option key={c.name}>{c.name}</option>)}
                </Select>
              </Field>
              <Field label="Art style">
                <Select value={form.style} onChange={(e) => set("style", e.target.value)}>
                  <option value="">Best match for category</option>
                  {Object.entries(STYLE_INFO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </Select>
              </Field>
              <Field label="Collection">
                <Select value={form.collectionId} onChange={(e) => set("collectionId", e.target.value)}>
                  <option value="">—</option>
                  {cols.data?.collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
              <Field label="Garment (print specs)" hint={garments.data?.garments.some((g) => g.verified) ? undefined : "No garment verified yet — templates are used until you verify one in Fulfillment."}>
                <Select value={form.garmentId} onChange={(e) => set("garmentId", e.target.value)}>
                  <option value="">Default</option>
                  {garments.data?.garments.map((g) => <option key={g.id} value={g.id}>{g.name}{g.verified ? " ✓" : " (unverified)"}</option>)}
                </Select>
              </Field>
              <Field label="Fixed headline (optional)" hint="Your own original text. Leave empty to let the studio write it."><Input value={form.headline} maxLength={28} onChange={(e) => set("headline", e.target.value)} /></Field>
              <Field label="Creative brief (optional)"><Textarea value={form.prompt} onChange={(e) => set("prompt", e.target.value)} placeholder="e.g. Heavy vintage texture, cream ink, for black tees" /></Field>
              {fin.data && !fin.data.permissions.allowAiGeneration && <Notice tone="amber">AI concept generation is off in Settings — designs use the procedural engine only.</Notice>}
              <Button variant="primary" className="w-full" loading={gen.isPending}><Sparkles className="h-4 w-4" />Generate {form.count} design{Number(form.count) === 1 ? "" : "s"}</Button>
              <p className="text-[11px] text-muted">Never copies existing graphics; brands, characters, teams and celebrities are blocked by the IP screen.</p>
            </form>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Batches" sub="Live progress — failed tasks can be retried individually" actions={failedTasks.length > 0 && <Button size="sm" variant="outline" onClick={async () => { await api("/api/tasks", { body: { action: "retry_failed" } }); toast.success("Failed tasks re-queued"); }}><RotateCcw className="h-3.5 w-3.5" />Retry all failed</Button>} />
            <div className="divide-y divide-line">
              {!tasks.data ? <Skeleton className="m-4 h-16" /> : tasks.data.batches.length === 0 ? <p className="p-4 text-sm text-muted">No batches yet.</p> : tasks.data.batches.slice(0, 6).map((b) => (
                <div key={b.id} className="px-4 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{b.label}</span>
                    <span className="shrink-0 text-xs text-muted">{b.done}/{b.total} rendered{b.failed ? ` · ${b.failed} failed` : ""} · {ago(b.createdAt)}</span>
                  </div>
                  <Progress className="mt-1.5" value={b.total ? (b.done / b.total) * 100 : 0} tone={b.failed ? "amber" : b.done === b.total ? "green" : "blue"} />
                </div>
              ))}
            </div>
            {(running.length > 0 || failedTasks.length > 0) && (
              <div className="border-t border-line px-4 py-2">
                {running.map((t) => (
                  <div key={t.id} className="flex items-center gap-2 py-1 text-xs"><StatusBadge status={t.status} /><span className="truncate">{t.label}</span><span className="ml-auto text-muted">{t.progress.note}</span></div>
                ))}
                {failedTasks.map((t) => (
                  <div key={t.id} className="flex items-center gap-2 py-1 text-xs"><StatusBadge status="failed" /><span className="truncate">{t.label} — <span className="text-muted">{t.error}</span></span>
                    <Button size="sm" variant="ghost" className="ml-auto" onClick={async () => { try { await api("/api/tasks", { body: { action: "retry", id: t.id } }); toast.success("Retrying"); } catch (e) { toast.error(String(e instanceof Error ? e.message : e)); } }}><RotateCcw className="h-3 w-3" />Retry</Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <div>
            <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-semibold">Recent designs</h2><Link href="/approvals?status=" className="text-xs text-info">All designs →</Link></div>
            {recent.data?.designs.length === 0 ? <Empty icon={Sparkles} title="No designs yet" sub="Use the form to generate your first batch." /> : (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-4">
                {(recent.data?.designs ?? []).map((d) => <DesignCard key={d.id} d={d} actions={actions} role={me.data?.user?.role} onPreview={() => setOpen(d.id)} />)}
              </div>
            )}
          </div>
        </div>
      </div>
      <DesignDrawer id={open} onClose={() => setOpen(null)} actions={actions} role={me.data?.user?.role} />
      {actions.node}
    </>
  );
}
export default function StudioPage() {
  return <Suspense><StudioInner /></Suspense>;
}
