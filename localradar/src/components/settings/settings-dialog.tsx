"use client";
import { useState } from "react";
import { BadgeCheck, Briefcase, CircleDollarSign, Database, KeyRound, Plug, SlidersHorizontal, Trash2, User, XCircle, Download, Mail } from "lucide-react";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { emptyScan, get, set, setUI, useStore } from "@/lib/store/store";
import { supabaseBrowser } from "@/lib/supabase/client";
import { CATEGORIES } from "@/lib/categories";
import type { Campaign } from "@/lib/scoring";
import { Dialog, DialogContent } from "../ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Segmented } from "../ui/segmented";
import { Switch } from "../ui/switch";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input, Label, NativeSelect, Textarea } from "../ui/input";
import { BudgetTab } from "./budget-tab";
import { cn } from "@/lib/utils";

export function SettingsDialog() {
  const open = useStore((s) => s.ui.settingsOpen);
  const tab = useStore((s) => s.ui.settingsTab);
  return (
    <Dialog open={open} onOpenChange={(o) => setUI({ settingsOpen: o })}>
      <DialogContent title="Settings" description="Data mode, budgets, integrations and campaigns" wide className="max-w-3xl" data-testid="settings-dialog">
        <Tabs value={tab} onValueChange={(v) => setUI({ settingsTab: v })}>
          <div className="scroll-thin overflow-x-auto border-b border-line px-5 py-2.5">
            <TabsList>
              <TabsTrigger value="general">
                <SlidersHorizontal /> General
              </TabsTrigger>
              <TabsTrigger value="budget" data-testid="tab-budget">
                <CircleDollarSign /> Budget & usage
              </TabsTrigger>
              <TabsTrigger value="integrations">
                <Plug /> Integrations
              </TabsTrigger>
              <TabsTrigger value="campaigns" data-testid="tab-campaigns">
                <Briefcase /> Campaigns
              </TabsTrigger>
              <TabsTrigger value="account">
                <User /> Account
              </TabsTrigger>
              <TabsTrigger value="data">
                <Database /> Data & privacy
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="general">
            <General />
          </TabsContent>
          <TabsContent value="budget">
            <BudgetTab />
          </TabsContent>
          <TabsContent value="integrations">
            <Integrations />
          </TabsContent>
          <TabsContent value="campaigns">
            <Campaigns />
          </TabsContent>
          <TabsContent value="account">
            <Account />
          </TabsContent>
          <TabsContent value="data">
            <DataPrivacy />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function Row({ title, desc, children }: { title: string; desc?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-b border-line py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="text-[13px] font-medium">{title}</div>
        {desc && <div className="text-[11.5px] text-muted">{desc}</div>}
      </div>
      <div className="shrink-0 sm:w-64">{children}</div>
    </div>
  );
}

function General() {
  const s = useStore(
    useShallow((st) => ({
      mode: st.mode,
      theme: st.theme,
      reducedMotion: st.reducedMotion,
      fieldLevel: st.fieldLevel,
      loadCardPhotos: st.loadCardPhotos,
      useAi: st.useAi,
      places: st.status?.places,
      anthropic: st.status?.anthropic,
    })),
  );
  const switchMode = (m: "demo" | "live") => {
    if (m === "live" && !s.places) {
      toast.error("Live mode needs GOOGLE_PLACES_API_KEY in .env.local (see Integrations).");
      return;
    }
    // Never mix synthetic and live results: clear the session when switching.
    set({ mode: m, businesses: [], newIds: {}, details: {}, selectedId: null, detailOpen: false, scan: emptyScan() });
    toast.success(m === "demo" ? "Demo mode — synthetic data only" : "Live mode — real Google data, billed to your key");
  };
  return (
    <div className="px-5 pb-5">
      <Row
        title="Data mode"
        desc={
          <>
            Demo uses clearly-labelled synthetic businesses and costs nothing. Live calls Google Places. Switching clears current results so the two are never mixed.
            {!s.places && <span className="text-amber"> Live needs a Google Places key.</span>}
          </>
        }
      >
        <Segmented ariaLabel="Data mode" value={s.mode} onChange={switchMode} options={[{ value: "demo", label: "Demo" }, { value: "live", label: "Live (Google)" }]} />
      </Row>
      <Row title="Theme">
        <Segmented ariaLabel="Theme" value={s.theme} onChange={(v) => set({ theme: v })} options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }]} />
      </Row>
      <Row title="Reduced motion" desc="Turns off radar sweeps, pulses and transitions.">
        <Segmented
          ariaLabel="Reduced motion"
          value={s.reducedMotion}
          onChange={(v) => set({ reducedMotion: v })}
          options={[{ value: "system", label: "System" }, { value: "on", label: "Reduce" }, { value: "off", label: "Full" }]}
        />
      </Row>
      <Row title="Fields per search" desc="Contact fields (rating, website, phone, open now) use Google's Enterprise SKU (~$35/1000 vs ~$32/1000). Without them, website opportunities can't be detected.">
        <Segmented ariaLabel="Field mask" value={s.fieldLevel} onChange={(v) => set({ fieldLevel: v })} options={[{ value: "contact", label: "Contact" }, { value: "basic", label: "Basic" }]} />
      </Row>
      <Row title="Photos in result cards" desc="Each photo is a billed request (~$0.007) in live mode. Off by default; photos still load on demand in the detail panel.">
        <Switch checked={s.loadCardPhotos} onCheckedChange={(v) => set({ loadCardPhotos: v })} aria-label="Load photos in result cards" />
      </Row>
      <Row title="Claude command parsing" desc={s.anthropic ? "Live mode sends your instruction (not business data) to Claude. Demo always uses the free rule parser." : "ANTHROPIC_API_KEY not set — using the rule parser."}>
        <Switch checked={s.useAi && !!s.anthropic} disabled={!s.anthropic} onCheckedChange={(v) => set({ useAi: v })} aria-label="Use Claude for command parsing" />
      </Row>
    </div>
  );
}

function Integrations() {
  const st = useStore((s) => s.status);
  const items = [
    { ok: st?.places, name: "Google Places API (New)", env: "GOOGLE_PLACES_API_KEY", desc: "Server-side key for search, details, photos and geocoding." },
    { ok: st?.mapsBrowserKey, name: "Google Maps JavaScript API", env: "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY", desc: "Browser key — restrict to your domains and the Maps JavaScript API only." },
    { ok: st?.mapId, name: "Map ID (optional)", env: "NEXT_PUBLIC_GOOGLE_MAP_ID", desc: "Your own vector Map ID; otherwise Google's DEMO_MAP_ID is used." },
    { ok: st?.anthropic, name: `Anthropic API${st?.anthropicModel ? ` · ${st.anthropicModel}` : ""}`, env: "ANTHROPIC_API_KEY", desc: "COMMANDER parsing and ANALYST summaries. Optional." },
    { ok: st?.supabase, name: "Supabase auth & sync", env: "NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY", desc: "Sign-in, saved references, campaigns, notes across devices. Optional." },
    { ok: st?.supabaseAdmin, name: "Supabase usage ledger", env: "SUPABASE_SERVICE_ROLE_KEY", desc: "Persistent server-side API usage tracking (needed on Vercel). Server only." },
  ];
  return (
    <div className="space-y-2 p-5" data-testid="integrations-tab">
      {items.map((i) => (
        <div key={i.env} className="flex items-start gap-3 rounded-lg border border-line bg-panel-2 p-3">
          {i.ok ? <BadgeCheck className="mt-0.5 size-4 text-radar" /> : <XCircle className="mt-0.5 size-4 text-muted" />}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[13px] font-medium">
              {i.name} <Badge variant={i.ok ? "green" : "default"}>{i.ok ? "configured" : "not configured"}</Badge>
            </div>
            <div className="text-[11.5px] text-muted">{i.desc}</div>
            <code className="mt-1 inline-flex items-center gap-1 rounded bg-bg-2 px-1.5 py-0.5 text-[11px]">
              <KeyRound className="size-3" /> {i.env}
            </code>
          </div>
        </div>
      ))}
      <p className="pt-2 text-[12px] text-muted">
        “Configured” means the variable is set, not that the key is valid — the first live request confirms it. Step-by-step setup: <b>docs/API_SETUP.md</b>. Keys are read from <code>.env.local</code>; restart <code>npm run dev</code> after editing it.
      </p>
    </div>
  );
}

const blankCampaign = (): Campaign => ({
  id: crypto.randomUUID(),
  name: "",
  categoryIds: [],
  radiusMiles: 10,
  requireNoWebsite: false,
  requirePhone: true,
  minRating: 0,
  notes: "",
  createdAt: new Date().toISOString(),
});

function Campaigns() {
  const { campaigns, active } = useStore(useShallow((s) => ({ campaigns: s.campaigns, active: s.activeCampaignId })));
  const [edit, setEdit] = useState<Campaign | null>(null);
  const save = () => {
    if (!edit) return;
    if (!edit.name.trim()) return toast.error("Give the campaign a name.");
    set((s) => ({ campaigns: s.campaigns.some((c) => c.id === edit.id) ? s.campaigns.map((c) => (c.id === edit.id ? edit : c)) : [...s.campaigns, edit] }));
    setEdit(null);
    toast.success("Campaign saved");
  };
  return (
    <div className="p-5" data-testid="campaigns-tab">
      <p className="mb-3 text-[12px] text-muted">
        Campaigns tune the PixelSpun opportunity score and power commands like “find businesses that match my PixelSpun campaign”. Outreach is always manual — LOCALRADAR never calls, emails or messages anyone.
      </p>
      <div className="mb-3 flex gap-2">
        <Button size="sm" onClick={() => setEdit(blankCampaign())} data-testid="new-campaign">
          New campaign
        </Button>
        {!campaigns.some((c) => c.name.toLowerCase() === "pixelspun") && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setEdit({ ...blankCampaign(), name: "PixelSpun", categoryIds: ["plumbers", "electricians", "roofers", "hvac", "auto-repair", "restaurants"], requireNoWebsite: false, notes: "Local service businesses that may need a new or better website." })}
          >
            Start from PixelSpun template
          </Button>
        )}
      </div>
      {edit && (
        <div className="mb-4 space-y-3 rounded-xl border border-blue/40 bg-panel-2 p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <Label>Name</Label>
              <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} className="mt-1" data-testid="campaign-name" />
            </label>
            <label>
              <Label>Campaign radius (mi)</Label>
              <Input type="number" min={1} max={30} value={edit.radiusMiles ?? ""} onChange={(e) => setEdit({ ...edit, radiusMiles: Number(e.target.value) || null })} className="mt-1" />
            </label>
          </div>
          <div>
            <Label>Target industries</Label>
            <div className="scroll-thin mt-1 grid max-h-40 grid-cols-2 gap-x-3 overflow-y-auto sm:grid-cols-3">
              {CATEGORIES.map((c) => (
                <label key={c.id} className="flex items-center gap-1.5 py-0.5 text-[12px]">
                  <input
                    type="checkbox"
                    checked={edit.categoryIds.includes(c.id)}
                    onChange={() => setEdit({ ...edit, categoryIds: edit.categoryIds.includes(c.id) ? edit.categoryIds.filter((x) => x !== c.id) : [...edit.categoryIds, c.id] })}
                  />
                  {c.label}
                </label>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-[12.5px]">
            <label className="flex items-center gap-2">
              <Switch checked={edit.requireNoWebsite} onCheckedChange={(v) => setEdit({ ...edit, requireNoWebsite: v })} /> Only businesses without a listed website
            </label>
            <label className="flex items-center gap-2">
              <Switch checked={edit.requirePhone} onCheckedChange={(v) => setEdit({ ...edit, requirePhone: v })} /> Require a public phone
            </label>
            <label className="flex items-center gap-2">
              Min rating
              <NativeSelect className="h-7 w-20" value={edit.minRating} onChange={(e) => setEdit({ ...edit, minRating: Number(e.target.value) })}>
                {[0, 3, 3.5, 4, 4.5].map((r) => (
                  <option key={r} value={r}>
                    {r ? `${r}+` : "Any"}
                  </option>
                ))}
              </NativeSelect>
            </label>
          </div>
          <label className="block">
            <Label>Requirements & notes</Label>
            <Textarea rows={2} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} className="mt-1" />
          </label>
          <div className="flex gap-2">
            <Button size="sm" onClick={save} data-testid="save-campaign">
              Save campaign
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEdit(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      <ul className="space-y-1.5">
        {campaigns.map((c) => (
          <li key={c.id} className={cn("flex items-center gap-2 rounded-lg border bg-panel-2 px-3 py-2", active === c.id ? "border-radar/50" : "border-line")} data-testid="campaign-item">
            <Briefcase className="size-4 text-purple" />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium">
                {c.name} {active === c.id && <Badge variant="green">active</Badge>}
              </div>
              <div className="truncate text-[11px] text-muted">
                {c.categoryIds.length} industries · {c.radiusMiles ?? "any"} mi{c.requireNoWebsite ? " · no website listed" : ""}
                {c.requirePhone ? " · phone required" : ""} · {Object.values(get().refs).filter((r) => r.campaignIds.includes(c.id)).length} saved businesses
              </div>
            </div>
            <Button size="sm" variant="ghost" onClick={() => set({ activeCampaignId: active === c.id ? null : c.id, pixelspun: true })}>
              {active === c.id ? "Deactivate" : "Activate"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEdit(c)}>
              Edit
            </Button>
            <Button size="icon-sm" variant="ghost" aria-label={`Delete ${c.name}`} onClick={() => set((s) => ({ campaigns: s.campaigns.filter((x) => x.id !== c.id), activeCampaignId: s.activeCampaignId === c.id ? null : s.activeCampaignId }))}>
              <Trash2 />
            </Button>
          </li>
        ))}
        {campaigns.length === 0 && !edit && <li className="text-[12.5px] text-muted">No campaigns yet.</li>}
      </ul>
    </div>
  );
}

function Account() {
  const user = useStore((s) => s.user);
  const supa = useStore((s) => s.status?.supabase);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  if (!supa)
    return (
      <div className="space-y-2 p-5 text-[13px]">
        <p>
          Your profile, saved businesses, campaigns and notes are stored <b>in this browser</b> (localStorage). To sign in and sync across devices, create a free Supabase project, run the migration in <code>supabase/migrations</code>, and add
          <code> NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code>.env.local</code>. See docs/API_SETUP.md.
        </p>
        <p className="text-muted">When Supabase auth is configured, live Google requests require a signed-in user, so a deployed copy can&apos;t be used by strangers to spend your API budget.</p>
      </div>
    );
  if (user)
    return (
      <div className="p-5 text-[13px]">
        Signed in as <b>{user.email}</b>. Saved references, notes, campaigns and preferences sync to Supabase (row-level security: only you can read them).
      </div>
    );
  return (
    <div className="space-y-3 p-5">
      <p className="text-[13px]">Sign in with a one-time email link.</p>
      <div className="flex gap-2">
        <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" aria-label="Email" />
        <Button
          disabled={!email.includes("@")}
          onClick={async () => {
            const { error } = (await supabaseBrowser()?.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } })) ?? { error: null };
            if (error) toast.error(error.message);
            else setSent(true);
          }}
        >
          <Mail /> Send link
        </Button>
      </div>
      {sent && <p className="text-[12.5px] text-radar">Check your inbox for the sign-in link.</p>}
    </div>
  );
}

function DataPrivacy() {
  const retention = useStore((s) => s.retentionDays);
  const exportData = () => {
    const s = get();
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), refs: s.refs, notes: s.notes, campaigns: s.campaigns, savedSearches: s.savedSearches }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "localradar-export.json";
    a.click();
  };
  return (
    <div className="px-5 pb-5">
      <div className="mt-4 rounded-lg border border-line bg-panel-2 p-3 text-[12.5px] text-muted">
        <p className="mb-1 font-medium text-fg">What is stored</p>
        <ul className="list-disc space-y-0.5 pl-5">
          <li>Google listing content (names, phones, websites, ratings, photos) stays in memory for this session only and is fetched again when needed.</li>
          <li>Saved references store the Google place ID, your pipeline stage, campaigns and timestamps — no Google content.</li>
          <li>Your notes and assessments are yours, stored separately from Google content.</li>
          <li>Website checks are independent fetches of the business&apos;s own site, kept for this session.</li>
        </ul>
      </div>
      <Row title="Note retention" desc="ARCHIVIST deletes notes older than this after each scan.">
        <NativeSelect value={retention} onChange={(e) => set({ retentionDays: Number(e.target.value) })} aria-label="Note retention">
          {[30, 90, 180, 365, 3650].map((d) => (
            <option key={d} value={d}>
              {d === 3650 ? "Keep" : `${d} days`}
            </option>
          ))}
        </NativeSelect>
      </Row>
      <Row title="Clear session results" desc="Removes the businesses currently on the map.">
        <Button variant="secondary" onClick={() => set({ businesses: [], details: {}, checks: {}, research: {}, selectedId: null, detailOpen: false, scan: emptyScan() })}>
          Clear results
        </Button>
      </Row>
      <Row title="Export your data" desc="Saved references, notes, campaigns and saved searches as JSON.">
        <Button variant="secondary" onClick={exportData}>
          <Download /> Export JSON
        </Button>
      </Row>
      <Row title="Delete all local data" desc="Clears everything LOCALRADAR stored in this browser.">
        <Button
          variant="danger"
          onClick={() => {
            if (!confirm("Delete all saved businesses, notes, campaigns and settings from this browser?")) return;
            localStorage.removeItem("localradar-v1");
            location.reload();
          }}
        >
          <Trash2 /> Delete local data
        </Button>
      </Row>
    </div>
  );
}
