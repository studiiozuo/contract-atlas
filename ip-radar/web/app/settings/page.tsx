"use client";
import { RotateCcw, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { Btn, Card, ErrorNote, Field, inputCls, Loading, Page, Table, Tag } from "@/components/ui";
import { api, useApi } from "@/lib/api";

type S = Record<string, Record<string, unknown>>;
type Resp = { settings: S; categories: string[]; jurisdictions: string[]; weight_labels: Record<string, string> };
type Integration = { name: string; kind: string; status: string; auth: string; url: string };
type Tool = { name: string; description: string; mutates: boolean; input_schema: Record<string, unknown> };

const DEFAULT_W: Record<string, number> = {
  copyright_evidence: 20, audience_demand: 15, franchise_scalability: 15, storytelling_potential: 10, animation_feasibility: 10,
  viral_potential: 10, merchandise_potential: 10, competitive_opportunity: 5, production_economics: 5,
};

export default function Settings() {
  const { data, error, reload } = useApi<Resp>("/api/settings", { live: false });
  const integ = useApi<{ items: Integration[] }>("/api/integrations", { live: false });
  const tools = useApi<{ tools: Tool[] }>("/api/tools", { live: false });
  const [w, setW] = useState<Record<string, number> | null>(null);
  const [scanner, setScanner] = useState<Record<string, unknown> | null>(null);
  const [llm, setLlm] = useState<Record<string, unknown> | null>(null);
  const [prod, setProd] = useState<Record<string, unknown> | null>(null);
  const [research, setResearch] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (!data) return;
    setW(data.settings.scoring_weights as Record<string, number>);
    setScanner(data.settings.scanner);
    setLlm(data.settings.llm);
    setProd(data.settings.production);
    setResearch(data.settings.research);
  }, [data]);

  const total = w ? Object.values(w).reduce((a, b) => a + Number(b || 0), 0) : 0;
  const put = (key: string, value: unknown) => async () => { const r = await api.put(`/api/settings/${key}`, value); reload(); return r; };

  return (
    <Page title="Settings" subtitle="Scoring weights, scan limits, spend authorization, production defaults, integrations and the MCP tool catalogue.">
      <ErrorNote error={error} />
      {!data || !w || !scanner || !llm || !prod || !research ? <Loading /> : (
        <div className="grid gap-3 xl:grid-cols-2">
          <Card title="Scoring weights" actions={<Tag tone={Math.abs(total - 100) < 1e-6 ? "radar" : "warn"}>total {total} / 100</Tag>}>
            <div className="grid grid-cols-2 gap-2">
              {Object.keys(DEFAULT_W).map((k) => (
                <Field key={k} label={data.weight_labels[k] ?? k}>
                  <input type="number" min={0} max={100} value={w[k]} onChange={(e) => setW({ ...w, [k]: Number(e.target.value) })} className={inputCls} />
                </Field>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <Btn variant="primary" icon={<Save size={14} />} disabled={Math.abs(total - 100) > 1e-6} title={Math.abs(total - 100) > 1e-6 ? "Weights must total exactly 100" : undefined} onClick={put("scoring_weights", w)} success="Weights saved; all scored stories queued for re-scoring">Save & re-score</Btn>
              <Btn variant="ghost" icon={<RotateCcw size={14} />} onClick={() => setW(DEFAULT_W)}>Defaults (20/15/15/10/10/10/10/5/5)</Btn>
            </div>
          </Card>

          <Card title="LLM generation (spend authorization)">
            <div className="space-y-3 text-[13px]">
              <p className="text-[12px] text-ink-2">Creative generation (bibles, scripts, characters) uses Claude only when you enable it here, with a monthly budget cap. Off: deterministic templates, clearly labelled, at no cost.</p>
              <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(llm.enabled)} onChange={(e) => setLlm({ ...llm, enabled: e.target.checked })} /> Enable LLM generation (authorizes metered API spend)</label>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Monthly budget (USD)"><input type="number" value={Number(llm.monthly_budget_usd)} onChange={(e) => setLlm({ ...llm, monthly_budget_usd: Number(e.target.value) })} className={inputCls} /></Field>
                <Field label="Max per task (USD)"><input type="number" step="0.1" value={Number(llm.per_task_max_usd)} onChange={(e) => setLlm({ ...llm, per_task_max_usd: Number(e.target.value) })} className={inputCls} /></Field>
              </div>
              <Btn variant="primary" icon={<Save size={14} />} onClick={put("llm", llm)} success="LLM settings saved">Save</Btn>
            </div>
          </Card>

          <Card title="Scanner limits">
            <div className="grid grid-cols-2 gap-2">
              <label className="col-span-2 flex items-center gap-2 text-[13px]"><input type="checkbox" checked={Boolean(scanner.enabled)} onChange={(e) => setScanner({ ...scanner, enabled: e.target.checked })} /> Automatic scans while the worker runs</label>
              <Field label="Interval (hours)"><input type="number" min={1} value={Number(scanner.interval_hours)} onChange={(e) => setScanner({ ...scanner, interval_hours: Number(e.target.value) })} className={inputCls} /></Field>
              <Field label="Max new stories per scan"><input type="number" min={1} max={200} value={Number(scanner.max_new_per_scan)} onChange={(e) => setScanner({ ...scanner, max_new_per_scan: Number(e.target.value) })} className={inputCls} /></Field>
              <Field label="Max catalog lookups per scan" hint="Gutenberg RDF at 1 request/second"><input type="number" min={1} value={Number(scanner.max_enrich_per_scan)} onChange={(e) => setScanner({ ...scanner, max_enrich_per_scan: Number(e.target.value) })} className={inputCls} /></Field>
              <Field label="Language"><input value={String(scanner.language ?? "en")} onChange={(e) => setScanner({ ...scanner, language: e.target.value })} className={inputCls} /></Field>
              <Field label="Sources">
                <div className="flex gap-3 text-[12px]">
                  {["gutenberg", "internet_archive"].map((s) => {
                    const cur = (scanner.sources as string[]) ?? [];
                    return <label key={s} className="flex items-center gap-1"><input type="checkbox" checked={cur.includes(s)} onChange={(e) => setScanner({ ...scanner, sources: e.target.checked ? [...cur, s] : cur.filter((x) => x !== s) })} />{s}</label>;
                  })}
                </div>
              </Field>
            </div>
            <div className="mt-3"><Btn variant="primary" icon={<Save size={14} />} onClick={put("scanner", scanner)} success="Scanner settings saved">Save</Btn></div>
          </Card>

          <Card title="Research & production defaults">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Primary jurisdiction">
                <select value={String(research.jurisdiction)} onChange={(e) => setResearch({ ...research, jurisdiction: e.target.value })} className={inputCls}>
                  {data.jurisdictions.map((j) => <option key={j}>{j}</option>)}
                </select>
              </Field>
              <label className="flex items-center gap-2 pt-5 text-[13px]"><input type="checkbox" checked={Boolean(research.auto_research_new)} onChange={(e) => setResearch({ ...research, auto_research_new: e.target.checked })} /> Auto-research new finds</label>
              <Field label="Default prompt platform">
                <select value={String(prod.default_platform)} onChange={(e) => setProd({ ...prod, default_platform: e.target.value })} className={inputCls}>
                  <option value="generic">generic</option><option value="openart">openart</option><option value="higgsfield">higgsfield</option>
                </select>
              </Field>
              <Field label="Episodes per season (15–20)"><input type="number" min={15} max={20} value={Number(prod.episodes_per_season)} onChange={(e) => setProd({ ...prod, episodes_per_season: Number(e.target.value) })} className={inputCls} /></Field>
            </div>
            <div className="mt-3 flex gap-2">
              <Btn variant="primary" icon={<Save size={14} />} onClick={async () => { await put("research", research)(); await put("production", prod)(); }} success="Defaults saved">Save</Btn>
            </div>
          </Card>

          <Card title="Integrations" pad={false} className="xl:col-span-2">
            <Table>
              <thead><tr><th>Integration</th><th>Used for</th><th>Status</th><th>Auth</th></tr></thead>
              <tbody>
                {(integ.data?.items ?? []).map((i) => (
                  <tr key={i.name}>
                    <td><a href={i.url} target="_blank" rel="noreferrer" className="hover:text-radar">{i.name}</a></td>
                    <td className="text-[12px] text-ink-2">{i.kind}</td>
                    <td className="text-[12px]"><Tag tone={i.status.startsWith("active") || i.status.startsWith("configured") ? "radar" : "warn"}>{i.status}</Tag></td>
                    <td className="text-[12px] text-ink-2">{i.auth}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          <Card title={`MCP tools (${tools.data?.tools.length ?? 0}), also exposed by the two MCP servers`} pad={false} className="xl:col-span-2">
            <Table>
              <thead><tr><th>Tool</th><th>Description</th><th>Mutates</th><th>Inputs</th></tr></thead>
              <tbody>
                {(tools.data?.tools ?? []).map((t) => (
                  <tr key={t.name}>
                    <td className="font-mono text-[12px]">{t.name}</td>
                    <td className="text-[12px] text-ink-2">{t.description}</td>
                    <td>{t.mutates ? <Tag tone="warn">yes</Tag> : <Tag>read-only</Tag>}</td>
                    <td className="font-mono text-[11px] text-ink-3">{Object.keys((t.input_schema.properties as Record<string, unknown>) ?? {}).join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
      )}
    </Page>
  );
}
