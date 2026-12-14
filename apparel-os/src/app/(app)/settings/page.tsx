"use client";
import { useEffect, useState } from "react";
import { Copy, Link2, Settings as Cog, UserPlus } from "lucide-react";
import { api, copyText, useAction, useApi } from "@/lib/client";
import { Badge, Button, Card, CardHeader, Field, Input, Modal, Notice, PageHeader, Select, Skeleton, Switch, Textarea, useConfirm } from "@/components/ui";
import type { AppSettings, ApprovalToken, AuditLog, Role, User } from "@/lib/types";
import { ago } from "@/lib/format";

type Data = { settings: AppSettings; users: Omit<User, "passwordHash">[]; audits: AuditLog[]; garments: { id: string; name: string; verified: boolean }[]; role: Role; appUrl: string | null };

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return <Card><CardHeader title={title} sub={sub} /><div className="space-y-4 p-4">{children}</div></Card>;
}

export default function SettingsPage() {
  const q = useApi<Data>("/api/settings");
  const [s, setS] = useState<AppSettings | null>(null);
  useEffect(() => { if (q.data && !s) setS(q.data.settings); }, [q.data, s]);
  const { ask, node } = useConfirm();
  const save = useAction((v: Partial<AppSettings>) => api("/api/settings", { method: "PUT", body: v }), { success: "Settings saved" });
  if (!q.data || !s) return <Skeleton className="h-96" />;
  const owner = q.data.role === "owner";
  const perm = async (k: keyof AppSettings["permissions"], v: boolean) => {
    const labels: Record<string, string> = { autoPublishApproved: "Approved designs will be published automatically once mapped. Approval will then authorise publishing.", allowListingFees: "Etsy charges a listing fee each time a listing is activated.", allowPaidAds: "Paid advertising can spend money. Agents still never start campaigns on their own.", allowAiGeneration: "Agents may make paid AI calls within budget." };
    if (v && k !== "allowAiGeneration" && !(await ask({ title: "Enable this permission?", body: labels[k], confirm: "Enable", tone: "danger" }))) return;
    const next = { ...s, permissions: { ...s.permissions, [k]: v } };
    setS(next);
    save.mutate({ permissions: next.permissions });
  };
  const num = (v: string) => Math.max(0, Number(v) || 0);
  return (
    <>
      <PageHeader icon={Cog} title="Settings" sub={owner ? "Owner settings. Every change is written to the audit log." : "Read-only — only the owner can change settings."} />
      <fieldset disabled={!owner} className="grid gap-4 lg:grid-cols-2">
        <Section title="Permissions" sub="Explicit authorisation for anything that publishes or spends">
          <Switch checked={s.permissions.allowAiGeneration} onChange={(v) => perm("allowAiGeneration", v)} label="Allow paid AI generation" sub="Claude calls for concepts, copy, QC and research (within budget)." />
          <Switch checked={s.permissions.autoPublishApproved} onChange={(v) => perm("autoPublishApproved", v)} label="Auto-publish approved designs" sub="Off: approval never publishes. You publish from the Publisher." />
          <Switch checked={s.permissions.allowListingFees} onChange={(v) => perm("allowListingFees", v)} label="Allow Etsy listing fees" sub="Off: Etsy listings are created as drafts only." />
          <Switch checked={s.permissions.allowPaidAds} onChange={(v) => perm("allowPaidAds", v)} label="Allow paid advertising" sub="Default off with a $0 budget." />
        </Section>
        <Section title="Budgets" sub="Agents pause nonessential work when exhausted">
          <div className="grid grid-cols-2 gap-3">
            {([["aiDailyUsd", "AI per day ($)"], ["aiMonthlyUsd", "AI per month ($)"], ["designsPerDay", "Designs per day"], ["listingFeesMonthlyUsd", "Listing fees / month ($)"], ["adsMonthlyUsd", "Paid ads / month ($)"], ["fulfillmentReserveUsd", "Fulfillment reserve ($)"]] as const).map(([k, l]) => (
              <Field key={k} label={l}><Input type="number" min={0} value={s.budgets[k]} onChange={(e) => setS({ ...s, budgets: { ...s.budgets, [k]: num(e.target.value) } })} /></Field>
            ))}
          </div>
          {s.budgets.adsMonthlyUsd > 0 && !s.permissions.allowPaidAds && <Notice tone="amber">An ads budget has no effect until paid advertising is allowed.</Notice>}
          <Button variant="primary" onClick={() => save.mutate({ budgets: s.budgets })}>Save budgets</Button>
        </Section>
        <Section title="Business">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Brand name"><Input value={s.brandName} onChange={(e) => setS({ ...s, brandName: e.target.value })} /></Field>
            <Field label="Daily order target"><Input type="number" min={1} value={s.dailyOrderTarget} onChange={(e) => setS({ ...s, dailyOrderTarget: num(e.target.value) })} /></Field>
            <Field label="Storefront URL" className="col-span-2" hint="Used for UTM links in marketing (live listing URLs are preferred)."><Input value={s.storefrontBaseUrl ?? ""} placeholder="https://shop.example.com" onChange={(e) => setS({ ...s, storefrontBaseUrl: e.target.value || undefined })} /></Field>
            <Field label="Default garment" className="col-span-2"><Select value={s.defaultGarmentId ?? ""} onChange={(e) => setS({ ...s, defaultGarmentId: e.target.value || undefined })}><option value="">—</option>{q.data.garments.map((g) => <option key={g.id} value={g.id}>{g.name}{g.verified ? "" : " (unverified)"}</option>)}</Select></Field>
          </div>
          <Button variant="primary" onClick={() => save.mutate({ brandName: s.brandName, dailyOrderTarget: s.dailyOrderTarget, storefrontBaseUrl: s.storefrontBaseUrl, defaultGarmentId: s.defaultGarmentId })}>Save</Button>
        </Section>
        <Section title="Listing disclosures" sub="Added to every listing description">
          <Field label="AI-assisted design disclosure"><Textarea value={s.disclosures.ai} onChange={(e) => setS({ ...s, disclosures: { ...s.disclosures, ai: e.target.value } })} /></Field>
          <Field label="Production partner disclosure"><Textarea value={s.disclosures.production} onChange={(e) => setS({ ...s, disclosures: { ...s.disclosures, production: e.target.value } })} /></Field>
          <Button variant="primary" onClick={() => save.mutate({ disclosures: s.disclosures })}>Save disclosures</Button>
        </Section>
        <Section title="Mobile approvals & links">
          <Switch checked={s.mobile.swipeGestures} onChange={(v) => { const m = { ...s.mobile, swipeGestures: v }; setS({ ...s, mobile: m }); save.mutate({ mobile: m }); }} label="Swipe gestures" sub="Right approve · left reject · up details (always confirmed)." />
          <Switch checked={s.mobile.autoAdvance} onChange={(v) => { const m = { ...s.mobile, autoAdvance: v }; setS({ ...s, mobile: m }); save.mutate({ mobile: m }); }} label="Auto-advance" sub="Show the next pending design after each decision." />
          <Field label="Approval link lifetime (hours)"><div className="flex gap-2"><Input type="number" min={1} max={336} value={s.approvalTokenHours} onChange={(e) => setS({ ...s, approvalTokenHours: Math.min(336, Math.max(1, num(e.target.value))) })} /><Button variant="outline" onClick={() => save.mutate({ approvalTokenHours: s.approvalTokenHours })}>Save</Button></div></Field>
          <div className="text-xs text-muted">Links use {q.data.appUrl ? <code>{q.data.appUrl}</code> : <>the deployment origin of the request (set <code>APP_URL</code> to pin it)</>}.</div>
        </Section>
      </fieldset>
      {owner && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <ReviewLinks />
          <Users users={q.data.users} />
          <Card className="lg:col-span-2">
            <CardHeader title="Recent audit log" sub="Full log: Activity → Audit log" />
            <ul className="max-h-80 divide-y divide-line overflow-y-auto text-sm">{q.data.audits.map((a) => <li key={a.id} className="flex gap-3 px-4 py-2"><span className="w-20 shrink-0 text-xs text-muted">{ago(a.at)}</span><span className="w-28 shrink-0 truncate">{a.actor}</span><span className="font-mono text-xs">{a.action}</span><span className="truncate text-xs text-muted">{a.detail}</span></li>)}</ul>
          </Card>
        </div>
      )}
      {node}
    </>
  );
}

function ReviewLinks() {
  const q = useApi<{ tokens: (Omit<ApprovalToken, "tokenHash"> & { active: boolean })[] }>("/api/review/links");
  const [issued, setIssued] = useState<string | null>(null);
  const issue = useAction(() => api<{ url: string }>("/api/review/links", { body: { action: "issue" } }), { success: "Review link created", onDone: (r) => setIssued(r.url) });
  const revoke = useAction((id: string) => api("/api/review/links", { body: { action: "revoke", id } }), { success: "Link revoked" });
  return (
    <Card>
      <CardHeader title="Approval links" sub="Secure, expiring, revocable. Opening a link never approves anything." actions={<Button size="sm" variant="primary" loading={issue.isPending} onClick={() => issue.mutate(undefined as never)}><Link2 className="h-3.5 w-3.5" />New phone review link</Button>} />
      {issued && <div className="flex items-center gap-2 border-b border-line bg-surface-2 px-4 py-2 text-xs"><code className="min-w-0 flex-1 truncate">{issued}</code><Button size="sm" variant="outline" onClick={() => copyText(issued, "Link copied")}><Copy className="h-3.5 w-3.5" />Copy</Button></div>}
      <ul className="max-h-72 divide-y divide-line overflow-y-auto text-sm">
        {q.data?.tokens.map((t) => (
          <li key={t.id} className="flex items-center gap-2 px-4 py-2">
            <Badge tone={t.active ? "green" : "gray"}>{t.active ? "active" : t.revokedAt ? "revoked" : "expired"}</Badge>
            <span className="min-w-0 flex-1 truncate text-xs">{t.scope === "queue" ? "Review queue" : `Design ${t.designId}`} · by {t.createdBy} · expires {new Date(t.expiresAt).toLocaleString()}{t.lastUsedAt && ` · used ${ago(t.lastUsedAt)}`}</span>
            {t.active && <Button size="sm" variant="ghost" onClick={() => revoke.mutate(t.id)}>Revoke</Button>}
          </li>
        ))}
        {!q.data?.tokens.length && <li className="p-4 text-muted">No links issued.</li>}
      </ul>
    </Card>
  );
}

function Users({ users }: { users: Data["users"] }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ email: "", name: "", role: "editor" as Role, password: "" });
  const create = useAction(() => api("/api/settings", { body: { action: "create_user", ...f } }), { success: "User created", onDone: () => { setOpen(false); setF({ email: "", name: "", role: "editor", password: "" }); } });
  const toggle = useAction((v: { id: string; disable: boolean }) => api("/api/settings", { body: { action: v.disable ? "disable_user" : "enable_user", id: v.id } }), { success: "Updated" });
  return (
    <Card>
      <CardHeader title="Users & roles" sub="Owner: everything. Editor: approve, revise, publish. Viewer: read-only." actions={<Button size="sm" variant="outline" onClick={() => setOpen(true)}><UserPlus className="h-3.5 w-3.5" />Add user</Button>} />
      <ul className="divide-y divide-line text-sm">
        {users.map((u) => (
          <li key={u.id} className="flex items-center gap-2 px-4 py-2"><span className="min-w-0 flex-1 truncate">{u.name} <span className="text-xs text-muted">{u.email}</span></span><Badge>{u.role}</Badge>{u.disabled && <Badge tone="red">disabled</Badge>}{u.role !== "owner" && <Button size="sm" variant="ghost" onClick={() => toggle.mutate({ id: u.id, disable: !u.disabled })}>{u.disabled ? "Enable" : "Disable"}</Button>}</li>
        ))}
        {!users.length && <li className="p-4 text-muted">Only the owner (APP_PASSWORD) can sign in.</li>}
      </ul>
      <Modal open={open} onOpenChange={setOpen} title="Add user" footer={<><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" loading={create.isPending} onClick={() => create.mutate(undefined as never)}>Create</Button></>}>
        <div className="space-y-3">
          <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Role"><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}><option value="editor">Editor</option><option value="viewer">Viewer</option></Select></Field>
          <Field label="Password" hint="At least 10 characters. Share it with them securely."><Input type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        </div>
      </Modal>
    </Card>
  );
}
