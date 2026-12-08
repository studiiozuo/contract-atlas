"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { SCORE_CATEGORIES, type BuyerType, type CompanyProfile, type Credential, type ScoringProfile } from "@/lib/types";
import { Badge, Btn, Card, inputCls, cn } from "./ui";
import { api } from "./client-utils";

const BUYERS: BuyerType[] = ["federal", "defense", "state", "municipal", "corporate", "international"];
const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-xs">
      <span className="mb-0.5 block text-[10.5px] font-semibold uppercase text-muted">{label}</span>
      {children}
      {hint && <span className="mt-0.5 block text-[10.5px] text-muted">{hint}</span>}
    </label>
  );
}

function CredList({ items, onChange, placeholder }: { items: Credential[]; onChange: (c: Credential[]) => void; placeholder: string }) {
  const [n, setN] = useState("");
  return (
    <div className="space-y-1">
      {items.map((c, i) => (
        <div key={i} className="flex items-center gap-1.5 text-xs">
          <span className="w-28 truncate font-medium">{c.name}</span>
          <label className="flex items-center gap-1"><input type="checkbox" checked={c.verified} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, verified: e.target.checked } : x)))} /> verified</label>
          <input type="date" value={c.expires?.slice(0, 10) ?? ""} onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, expires: e.target.value || undefined } : x)))} className={cn(inputCls, "w-auto")} title="Expires" />
          <button className="text-muted hover:text-neg" onClick={() => onChange(items.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <div className="flex gap-1">
        <input value={n} onChange={(e) => setN(e.target.value)} placeholder={placeholder} className={inputCls} />
        <Btn disabled={!n.trim()} onClick={() => { onChange([...items, { name: n.trim(), verified: false }]); setN(""); }}>Add</Btn>
      </div>
    </div>
  );
}

export function SettingsClient({ profile, profiles, scoring, budget, hasSample }: { profile: CompanyProfile; profiles: { id: string; name: string }[]; scoring: ScoringProfile; budget: number; hasSample: boolean }) {
  const router = useRouter();
  const [p, setP] = useState(profile);
  const [w, setW] = useState(scoring.weights);
  const [spName, setSpName] = useState(scoring.id === "default" ? "Custom" : scoring.name);
  const [margin, setMargin] = useState(scoring.targetMargin);
  const [b, setB] = useState(budget);
  const [msg, setMsg] = useState<Record<string, string>>({});
  const say = (k: string, v: string) => setMsg((m) => ({ ...m, [k]: v }));
  const run = async (k: string, fn: () => Promise<unknown>, done = "Saved") => { say(k, "…"); try { await fn(); say(k, done); router.refresh(); } catch (e) { say(k, e instanceof Error ? e.message : "Error"); } };
  const set = <K extends keyof CompanyProfile>(k: K, v: CompanyProfile[K]) => setP({ ...p, [k]: v });
  const total = Object.values(w).reduce((a, x) => a + x, 0);

  return (
    <div className="space-y-3">
      <Card title="Company profiles" action={<span className="text-[11px] text-muted">{msg.profiles}</span>}>
        <div className="flex flex-wrap items-center gap-1.5">
          <select value={profile.id} onChange={(e) => run("profiles", () => api("/api/profile", "POST", { action: "switch", id: e.target.value }).then(() => location.reload()), "Switched")} className={cn(inputCls, "w-64")}>
            {profiles.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <Btn onClick={() => { const name = prompt("New profile name"); if (name) run("profiles", () => api("/api/profile", "POST", { action: "create", name }).then(() => location.reload()), "Created"); }}>New profile</Btn>
          <Btn variant="danger" disabled={profiles.length <= 1} onClick={() => { if (confirm(`Delete profile “${profile.name}”?`)) run("profiles", () => api("/api/profile", "POST", { action: "delete", id: profile.id }).then(() => location.reload()), "Deleted"); }}>Delete</Btn>
        </div>
      </Card>

      <Card title="Founder / company profile" action={<span className="flex items-center gap-2"><span className="text-[11px] text-muted">{msg.profile}</span><Btn variant="primary" onClick={() => run("profile", () => api("/api/profile", "PUT", p))}>Save profile</Btn></span>}>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <Field label="Company name"><input value={p.name} onChange={(e) => set("name", e.target.value)} className={inputCls} /></Field>
          <Field label="Entity type"><input value={p.entityType} onChange={(e) => set("entityType", e.target.value)} placeholder="LLC, S-Corp…" className={inputCls} /></Field>
          <Field label="Location / state code"><div className="flex gap-1"><input value={p.location} onChange={(e) => set("location", e.target.value)} placeholder="Austin, TX" className={inputCls} /><input value={p.state ?? ""} onChange={(e) => set("state", e.target.value.toUpperCase().slice(0, 2) || undefined)} placeholder="TX" className={cn(inputCls, "w-14")} /></div></Field>
          <Field label="Industries" hint="comma-separated"><input value={p.industries.join(", ")} onChange={(e) => set("industries", list(e.target.value))} className={inputCls} /></Field>
          <Field label="NAICS codes" hint="comma-separated, 2–6 digits"><input value={p.naicsCodes.join(", ")} onChange={(e) => set("naicsCodes", list(e.target.value))} className={inputCls} /></Field>
          <Field label="Service area" hint="state codes or NATIONWIDE"><input value={p.serviceArea.join(", ")} onChange={(e) => set("serviceArea", list(e.target.value).map((x) => x.toUpperCase()))} className={inputCls} /></Field>
          <Field label="Products & services"><textarea value={p.productsServices} onChange={(e) => set("productsServices", e.target.value)} rows={3} className={inputCls} /></Field>
          <Field label="Capabilities" hint="comma-separated; only what you can actually deliver"><textarea value={p.capabilities.join(", ")} onChange={(e) => set("capabilities", list(e.target.value))} rows={3} className={inputCls} /></Field>
          <Field label="Production / delivery capacity"><textarea value={p.productionCapacity} onChange={(e) => set("productionCapacity", e.target.value)} rows={3} className={inputCls} /></Field>
          <Field label="Available cash ($)"><input type="number" value={p.availableCash} onChange={(e) => set("availableCash", Number(e.target.value))} className={inputCls} /></Field>
          <Field label="Max working capital to commit ($)"><input type="number" value={p.maxWorkingCapital} onChange={(e) => set("maxWorkingCapital", Number(e.target.value))} className={inputCls} /></Field>
          <Field label="Employees"><input type="number" value={p.employees} onChange={(e) => set("employees", Number(e.target.value))} className={inputCls} /></Field>
          <Field label="Bonding capacity ($)"><input type="number" value={p.bondingCapacity} onChange={(e) => set("bondingCapacity", Number(e.target.value))} className={inputCls} /></Field>
          <Field label="Insurance (GL / professional $)">
            <div className="flex items-center gap-1">
              <input type="number" value={p.insurance.generalLiability} onChange={(e) => set("insurance", { ...p.insurance, generalLiability: Number(e.target.value) })} className={inputCls} />
              <input type="number" value={p.insurance.professionalLiability} onChange={(e) => set("insurance", { ...p.insurance, professionalLiability: Number(e.target.value) })} className={inputCls} />
              <label className="flex items-center gap-1 whitespace-nowrap"><input type="checkbox" checked={p.insurance.verified} onChange={(e) => set("insurance", { ...p.insurance, verified: e.target.checked })} /> verified</label>
            </div>
          </Field>
          <Field label="Supplier relationships" hint="comma-separated"><input value={p.supplierRelationships.join(", ")} onChange={(e) => set("supplierRelationships", list(e.target.value))} className={inputCls} /></Field>
          <Field label="SAM.gov registration">
            <div className="flex items-center gap-1.5">
              <label className="flex items-center gap-1"><input type="checkbox" checked={p.samRegistered.verified} onChange={(e) => set("samRegistered", { ...p.samRegistered, verified: e.target.checked })} /> active & verified</label>
              <input type="date" value={p.samRegistered.expires?.slice(0, 10) ?? ""} onChange={(e) => set("samRegistered", { ...p.samRegistered, expires: e.target.value || undefined })} className={cn(inputCls, "w-auto")} title="Expires" />
            </div>
          </Field>
          <Field label="UEI / CAGE"><div className="flex gap-1"><input value={p.uei ?? ""} onChange={(e) => set("uei", e.target.value || undefined)} placeholder="UEI" className={inputCls} /><input value={p.cageCode ?? ""} onChange={(e) => set("cageCode", e.target.value || undefined)} placeholder="CAGE" className={inputCls} /></div></Field>
          <Field label="Designations (set-aside)" hint="e.g. SBA, 8A, WOSB, EDWOSB, SDVOSB, HUBZone"><CredList items={p.designations} onChange={(v) => set("designations", v)} placeholder="Designation" /></Field>
          <Field label="Certifications / licenses"><CredList items={p.certifications} onChange={(v) => set("certifications", v)} placeholder="e.g. ISO 9001" /></Field>
          <Field label="Past performance" hint="Real, documented work only. Unverified entries are never presented as verified in proposals.">
            <div className="space-y-1">
              {p.pastPerformance.map((x, i) => (
                <div key={i} className="flex items-center gap-1 text-xs">
                  <span className="flex-1 truncate">{x.title} — {x.customer} ({x.year})</span>
                  {x.verified ? <Badge tone="pos">verified</Badge> : <Badge tone="warn">unverified</Badge>}
                  <button className="text-muted hover:text-neg" onClick={() => set("pastPerformance", p.pastPerformance.filter((_, j) => j !== i))}>×</button>
                </div>
              ))}
              <Btn onClick={() => { const title = prompt("Project title"); if (!title) return; const customer = prompt("Customer") ?? ""; const value = Number(prompt("Contract value $") ?? 0); const year = Number(prompt("Year", String(new Date().getFullYear()))); const verified = confirm("Do you hold documentation (contract, invoice, reference) for this? OK = verified"); set("pastPerformance", [...p.pastPerformance, { title, customer, value, year, verified }]); }}>Add past performance</Btn>
            </div>
          </Field>
        </div>
        <div className="mt-3 grid gap-3 border-t border-line pt-3 md:grid-cols-3">
          <Field label="Contract value range ($)"><div className="flex gap-1"><input type="number" value={p.preferences.minContractValue} onChange={(e) => set("preferences", { ...p.preferences, minContractValue: Number(e.target.value) })} className={inputCls} /><input type="number" value={p.preferences.maxContractValue} onChange={(e) => set("preferences", { ...p.preferences, maxContractValue: Number(e.target.value) })} className={inputCls} /></div></Field>
          <Field label="Preferred buyer types">
            <div className="flex flex-wrap gap-2 text-xs">
              {BUYERS.map((bt) => <label key={bt} className="flex items-center gap-1"><input type="checkbox" checked={p.preferences.preferredBuyerTypes.includes(bt)} onChange={(e) => set("preferences", { ...p.preferences, preferredBuyerTypes: e.target.checked ? [...p.preferences.preferredBuyerTypes, bt] : p.preferences.preferredBuyerTypes.filter((x) => x !== bt) })} />{bt}</label>)}
            </div>
          </Field>
          <Field label="Exclude keywords" hint="comma-separated"><input value={p.preferences.excludeKeywords.join(", ")} onChange={(e) => set("preferences", { ...p.preferences, excludeKeywords: list(e.target.value) })} className={inputCls} /></Field>
        </div>
      </Card>

      <div className="grid gap-3 lg:grid-cols-[2fr_1fr]">
        <Card title="Scoring weights" action={<span className="flex items-center gap-2"><span className={cn("text-[11px]", total === 100 ? "text-muted" : "text-warn")}>{total} pts {total !== 100 && "(will be normalized to 100)"}</span><span className="text-[11px] text-muted">{msg.scoring}</span><Btn variant="primary" onClick={() => run("scoring", () => api("/api/scoring", "PUT", { id: scoring.id, name: spName, weights: w, targetMargin: margin }))}>Save & apply</Btn></span>}>
          <div className="grid gap-x-6 gap-y-1.5 md:grid-cols-2">
            {SCORE_CATEGORIES.map((c) => (
              <label key={c.key} className="flex items-center gap-2 text-xs">
                <span className="w-56 truncate" title={c.label}>{c.label}</span>
                <input type="range" min={0} max={40} value={w[c.key]} onChange={(e) => setW({ ...w, [c.key]: Number(e.target.value) })} className="flex-1 accent-[var(--accent)]" />
                <span className="w-8 text-right tabular-nums">{w[c.key]}</span>
                <span className="w-10 text-[10.5px] text-muted">def {c.max}</span>
              </label>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <Field label="Profile name"><input value={spName} onChange={(e) => setSpName(e.target.value)} className={cn(inputCls, "w-40")} /></Field>
            <Field label="Target margin (full points)"><input type="number" step={0.01} min={0.01} max={1} value={margin} onChange={(e) => setMargin(Number(e.target.value))} className={cn(inputCls, "w-24")} /></Field>
            <Btn variant="ghost" onClick={() => setW(Object.fromEntries(SCORE_CATEGORIES.map((c) => [c.key, c.max])) as ScoringProfile["weights"])}>Reset to defaults</Btn>
          </div>
          <p className="mt-2 text-[10.5px] text-muted">The score ranks opportunities for attention. It is a deterministic, explainable heuristic — not a statistically validated win probability. Eligibility gates override any score.</p>
        </Card>
        <div className="space-y-3">
          <Card title="AI budget">
            <Field label="Monthly AI spend cap (USD)" hint="Agents stop making AI calls once the cap is reached; each agent also has its own budget in Agent Center.">
              <div className="flex gap-1"><input type="number" value={b} onChange={(e) => setB(Number(e.target.value))} className={inputCls} /><Btn variant="primary" onClick={() => run("budget", () => api("/api/settings", "PATCH", { aiMonthlyBudgetUsd: b }))}>Save</Btn></div>
            </Field>
            <span className="text-[11px] text-muted">{msg.budget}</span>
          </Card>
          <Card title="Sample data">
            <p className="mb-2 text-xs text-muted">Clearly-labelled fictional records to explore the app. Sample items never count toward real metrics and carry a low confidence cap.</p>
            <div className="flex gap-1.5">
              <Btn onClick={() => run("sample", () => api("/api/sample", "POST"), "Loaded")}>Load sample data</Btn>
              <Btn variant="danger" disabled={!hasSample} onClick={() => run("sample", () => api("/api/sample", "DELETE"), "Removed")}>Remove sample data</Btn>
            </div>
            <span className="text-[11px] text-muted">{msg.sample}</span>
          </Card>
        </div>
      </div>
    </div>
  );
}
