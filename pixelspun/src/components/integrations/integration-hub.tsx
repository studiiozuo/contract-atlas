"use client";
import { When, utc } from "../radar/when";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ExternalLink, KeyRound, Plug, Unplug } from "lucide-react";
import { api, errText } from "../api";
import { Badge, Button, Card, cn, PageHeader, type Tone } from "../ui";

type Item = Awaited<ReturnType<typeof import("@/lib/integrations").listIntegrations>>[number];
interface Log { id: string; action: string; created_at: string; details: { status?: string; detail?: string } }

const TONE: Record<string, Tone> = { CONNECTED: "green", NOT_CONNECTED: "gray", ACTION_REQUIRED: "yellow", UNSUPPORTED: "violet", ERROR: "red" };
const HELP: Record<string, string> = {
  CONNECTED: "Last live test succeeded.",
  NOT_CONNECTED: "Required server environment variables are not set.",
  ACTION_REQUIRED: "Configured but never tested — run a test.",
  UNSUPPORTED: "No verified API for this use. Manual mode only.",
  ERROR: "Last live test failed.",
};

function IntegrationCard({ it, isAdmin }: { it: Item; isAdmin: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [logs, setLogs] = useState<Log[] | null>(null);
  async function run(action: "test" | "disconnect") {
    setBusy(action);
    setMsg(null);
    try {
      const r = await api<{ status?: string; detail?: string }>(`/api/integrations/${it.key}`, { method: "POST", json: { action } });
      setMsg({ ok: r.status ? r.status === "CONNECTED" : true, text: action === "test" ? `${r.status}: ${r.detail}` : "Disconnected" });
      router.refresh();
      if (logs) loadLogs();
    } catch (e) {
      setMsg({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  }
  async function loadLogs() {
    const r = await api<{ logs: Log[] }>(`/api/integrations/${it.key}`).catch(() => ({ logs: [] }));
    setLogs(r.logs);
  }
  return (
    <Card className="flex flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold">{it.name}</h3>
          <p className="mt-0.5 text-xs text-muted">{it.purpose}</p>
        </div>
        <Badge tone={TONE[it.status]}>{it.status.replace("_", " ")}</Badge>
      </div>
      <p className="mt-1 text-[11px] text-muted">{HELP[it.status]}</p>
      <dl className="mt-3 space-y-1.5 text-xs">
        {it.env_keys.length > 0 && (
          <div><dt className="text-muted">Server env keys</dt><dd className="mt-0.5 flex flex-wrap gap-1">{it.env_keys.map((k) => <code key={k} className="num inline-flex items-center gap-1 rounded bg-panel-2 px-1.5 py-0.5 text-[10px]"><KeyRound size={10} />{k}</code>)}</dd></div>
        )}
        {it.scopes.length > 0 && <div><dt className="text-muted">Scopes</dt><dd>{it.scopes.join(", ")}</dd></div>}
        {it.supported_actions.length > 0 && <div><dt className="text-muted">Supported actions</dt><dd>{it.supported_actions.join(" · ")}</dd></div>}
        {it.manual_mode && <div><dt className="text-muted">Manual mode</dt><dd>{it.manual_mode}</dd></div>}
        <div className="num grid grid-cols-2 gap-x-3 text-[11px] text-muted">
          <span>Last success: {<When iso={it.last_success_at} />}</span><span>Last test: {<When iso={it.last_tested_at} />}</span>
          <span>Usage: {it.usage_count}</span>
        </div>
        {it.last_error && <div className="break-words text-[11px] text-err">Last error: {it.last_error}</div>}
      </dl>
      <div className="mt-auto pt-3">
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && it.status !== "UNSUPPORTED" && <Button size="sm" disabled={!!busy || !it.configured} onClick={() => run("test")} title={it.configured ? "" : "Set the env keys on the server first"}><Plug size={13} /> {busy === "test" ? "Testing…" : "Test connection"}</Button>}
          {isAdmin && (it.status === "CONNECTED" || it.status === "ERROR") && <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => run("disconnect")}><Unplug size={13} /> Disconnect</Button>}
          <Button size="sm" variant="ghost" onClick={() => (logs ? setLogs(null) : loadLogs())}>{logs ? "Hide logs" : "Logs"}</Button>
          {it.docs && <a className="ml-auto inline-flex items-center gap-1 text-xs text-accent-2" href={it.docs} target="_blank" rel="noopener noreferrer">Docs <ExternalLink size={11} /></a>}
        </div>
        {msg && <p role="status" className={cn("mt-2 break-words text-xs", msg.ok ? "text-accent" : "text-err")}>{msg.text}</p>}
        {logs && (
          <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-[11px] text-muted">
            {logs.length === 0 && <li>No test or disconnect events yet.</li>}
            {logs.map((l) => <li key={l.id} className="num">{new Date(l.created_at).toLocaleString()} · {l.action.replace("integration.", "")} · {l.details.status ?? ""} {l.details.detail ?? ""}</li>)}
          </ul>
        )}
      </div>
    </Card>
  );
}

export function IntegrationHub({ items, isAdmin }: { items: Item[]; isAdmin: boolean }) {
  const counts = items.reduce<Record<string, number>>((a, i) => ((a[i.status] = (a[i.status] ?? 0) + 1), a), {});
  return (
    <div>
      <PageHeader n="10" title="Integration Hub" sub="Real connection state, from live tests only. A connection is never shown as working until a test against the real endpoint succeeds." />
      <Card className="mb-4 flex gap-3 p-3 text-xs text-muted">
        <KeyRound size={18} className="shrink-0 text-accent-2" />
        <p>Credentials are set <b className="text-fg">server-side through environment variables</b> (or your deployment&apos;s secret manager) and are never entered into or sent to the browser. Providers marked <b className="text-fg">UNSUPPORTED</b>, such as Whop Content Rewards and TikTok/Instagram publishing, have no verified API for this workflow and run in documented manual mode.</p>
      </Card>
      <div className="mb-4 flex flex-wrap gap-2">{Object.entries(counts).map(([k, n]) => <Badge key={k} tone={TONE[k]}>{k.replace("_", " ")} {n}</Badge>)}</div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{items.map((it) => <IntegrationCard key={it.key} it={it} isAdmin={isAdmin} />)}</div>
    </div>
  );
}
