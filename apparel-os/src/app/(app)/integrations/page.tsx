"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ExternalLink, KeyRound, Plug, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api, useAction, useApi } from "@/lib/client";
import { Badge, Button, Card, CardHeader, Field, Input, Notice, PageHeader, Skeleton, useConfirm } from "@/components/ui";
import type { IntegrationView } from "@/lib/integrations";
import { ago } from "@/lib/format";

const STATUS: Record<IntegrationView["status"], { tone: "green" | "blue" | "gray" | "red" | "amber"; label: string }> = {
  connected: { tone: "green", label: "Connected" },
  configured: { tone: "blue", label: "Configured — not tested" },
  not_configured: { tone: "gray", label: "Not configured" },
  error: { tone: "red", label: "Error" },
  assisted: { tone: "amber", label: "Assisted workflow" },
};

function IntegrationCard({ i }: { i: IntegrationView }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const { ask, node } = useConfirm();
  const save = useAction(() => api("/api/integrations", { body: { action: "save", id: i.id, values: vals } }), { success: "Saved — encrypted on the server", onDone: () => setVals({}) });
  const test = useAction(() => api<{ ok: boolean; detail: string }>("/api/integrations", { body: { action: "test", id: i.id } }), { success: (r) => (r.ok ? `Connected: ${r.detail}` : null), onDone: (r) => { if (!r.ok) toast.error(r.detail); } });
  const disconnect = useAction(() => api("/api/integrations", { body: { action: "disconnect", id: i.id } }), { success: "Credentials removed" });
  const editable = i.mode === "api" && i.id !== "anthropic";
  const st = STATUS[i.status];
  return (
    <Card id={i.id}>
      <CardHeader title={<span className="flex items-center gap-2">{i.name}<Badge tone={st.tone} dot>{st.label}</Badge></span>} sub={`${i.modeLabel} · ${i.summary}`} />
      <div className="space-y-3 p-4 text-sm">
        {i.detail && <div className={i.status === "error" ? "text-bad" : "text-muted"}>{i.detail}{i.lastTestedAt && ` · tested ${ago(i.lastTestedAt)}`}{i.account && ` · ${i.account}`}</div>}
        {i.fields.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {i.fields.map((f) => (
              <Field key={f.key} label={f.label} hint={<>{f.help}{f.set && <span className="ml-1 text-ok">· set via {f.source}</span>}</>}>
                {editable ? <Input type={f.secret ? "password" : "text"} autoComplete="off" placeholder={f.set ? (f.secret ? "•••••••• (leave blank to keep)" : f.hint ?? "set") : f.hint ?? ""} value={vals[f.key] ?? ""} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} /> : <div className="flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-3 font-mono text-xs">{f.set ? <><CheckCircle2 className="h-3.5 w-3.5 text-ok" />{f.key} set ({f.source})</> : <><XCircle className="h-3.5 w-3.5 text-muted" />{f.key} not set</>}</div>}
              </Field>
            ))}
          </div>
        )}
        {i.steps.length > 0 && <details className="rounded-lg bg-surface-2 p-3"><summary className="cursor-pointer text-xs font-medium">Setup steps</summary><ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-muted">{i.steps.map((s) => <li key={s}>{s}</li>)}</ol></details>}
        <div className="flex flex-wrap items-center gap-2">
          {editable && <Button size="sm" variant="primary" disabled={!Object.values(vals).some((v) => v.trim())} loading={save.isPending} onClick={() => save.mutate(undefined as never)}><KeyRound className="h-3.5 w-3.5" />Save credentials</Button>}
          {i.testable && <Button size="sm" variant="outline" loading={test.isPending} onClick={() => test.mutate(undefined as never)}>Test connection</Button>}
          {i.oauth && <a href={i.oauth}><Button size="sm" variant="outline">Connect Etsy (OAuth)</Button></a>}
          {editable && i.fields.some((f) => f.set && f.source === "vault") && <Button size="sm" variant="ghost" onClick={async () => { if (await ask({ title: `Disconnect ${i.name}?`, body: "Stored credentials are deleted. Environment variables are not affected.", confirm: "Disconnect", tone: "danger" })) disconnect.mutate(undefined as never); }}>Disconnect</Button>}
          <span className="ml-auto flex flex-wrap gap-3">{i.docs.map((d) => <a key={d.url} href={d.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-info hover:underline">{d.label}<ExternalLink className="h-3 w-3" /></a>)}</span>
        </div>
      </div>
      {node}
    </Card>
  );
}

function Inner() {
  const sp = useSearchParams();
  const q = useApi<{ integrations: IntegrationView[] }>("/api/integrations");
  useEffect(() => {
    const e = sp.get("etsy");
    if (e === "connected") toast.success("Etsy connected");
    else if (e) toast.error(`Etsy connection failed: ${e}`);
  }, [sp]);
  const groups: [string, IntegrationView["mode"][]][] = [["Sales channels & AI (live APIs)", ["api"]], ["Assisted & MCP workflows", ["assisted", "dev_mcp"]], ["Infrastructure", ["infrastructure"]]];
  return (
    <>
      <PageHeader icon={Plug} title="Integrations" sub="Credentials are stored server-side only (environment variables or the AES-256-GCM vault) and are never sent to the browser." />
      <Notice tone="blue" className="mb-4" title="Nothing here is simulated">A channel shows Connected only after a real API call succeeds. Tapstitch has no public API we can verify, so fulfillment setup is an assisted workflow; Higgsfield is available through its MCP server in Claude Code, with an import path for its outputs.</Notice>
      {!q.data ? <Skeleton className="h-96" /> : groups.map(([title, modes]) => (
        <section key={title} className="mb-6">
          <h2 className="mb-2 text-sm font-semibold text-muted">{title}</h2>
          <div className="grid gap-4 lg:grid-cols-2">{q.data.integrations.filter((i) => modes.includes(i.mode)).map((i) => <IntegrationCard key={i.id} i={i} />)}</div>
        </section>
      ))}
    </>
  );
}
export default function IntegrationsPage() {
  return <Suspense><Inner /></Suspense>;
}
