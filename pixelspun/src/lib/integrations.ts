import "server-only";
// Integration Hub. A card is CONNECTED only after a real request succeeded. Nothing is simulated.
// Where a provider offers no supported API for an action, the card says UNSUPPORTED → manual mode.
import { db } from "./db/store";
import type { IntegrationStatus } from "./db/types";
import { audit } from "./audit";
import { video } from "./video/client";

export interface ProviderDef {
  key: string; name: string; purpose: string; envKeys: string[]; scopes: string[];
  supportedActions: string[]; manualMode: string; docs: string;
  /** null = no verified runtime API for our use case */
  test: null | (() => Promise<{ ok: boolean; detail: string }>);
}

async function get(url: string, headers: Record<string, string>) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
  return { ok: r.ok, detail: `HTTP ${r.status}` };
}

export const PROVIDERS: ProviderDef[] = [
  { key: "whop", name: "Whop", purpose: "Campaign marketplace", envKeys: ["WHOP_API_KEY"], scopes: [], supportedActions: [],
    manualMode: "Whop does not document a Content Rewards campaign or submission API. Import campaigns manually (URL + pasted terms) and submit clips in the Whop dashboard.",
    docs: "https://docs.whop.com", test: null },
  { key: "content_rewards", name: "Content Rewards", purpose: "Clipping campaigns", envKeys: [], scopes: [], supportedActions: [],
    manualMode: "No public submission API is documented. Record submissions and payouts manually in Distribution / Revenue.", docs: "https://docs.whop.com/manage-your-business/growth-marketing/content-rewards", test: null },
  { key: "claude", name: "Claude (Anthropic)", purpose: "Terms extraction, candidate re-scoring", envKeys: ["ANTHROPIC_API_KEY"], scopes: ["messages"], supportedActions: ["structured extraction", "classification"],
    manualMode: "Deterministic engines run without Claude; AI refinement is skipped.", docs: "https://platform.claude.com/docs",
    test: () => get("https://api.anthropic.com/v1/models", { "x-api-key": process.env.ANTHROPIC_API_KEY ?? "", "anthropic-version": "2023-06-01" }) },
  { key: "grok", name: "Grok (xAI)", purpose: "Optional secondary model", envKeys: ["XAI_API_KEY"], scopes: [], supportedActions: [],
    manualMode: "Not used by any agent yet; adapter reserved.", docs: "https://docs.x.ai", test: () => get("https://api.x.ai/v1/models", { authorization: `Bearer ${process.env.XAI_API_KEY ?? ""}` }) },
  { key: "higgsfield", name: "Higgsfield", purpose: "Generated creative assets", envKeys: [], scopes: [], supportedActions: [],
    manualMode: "Available to developers as an MCP server in Claude Code only; no runtime API is integrated. Generated media also requires campaign permission + budget approval.", docs: "https://higgsfield.ai", test: null },
  { key: "tiktok", name: "TikTok", purpose: "Publishing", envKeys: ["TIKTOK_CLIENT_KEY", "TIKTOK_ACCESS_TOKEN"], scopes: ["video.publish"], supportedActions: [],
    manualMode: "Content Posting API requires an approved TikTok developer app + OAuth (not configured). Use manual publishing packages.", docs: "https://developers.tiktok.com/doc/content-posting-api-get-started", test: null },
  { key: "instagram", name: "Instagram", purpose: "Publishing (Reels)", envKeys: ["INSTAGRAM_ACCESS_TOKEN"], scopes: ["instagram_content_publish"], supportedActions: [],
    manualMode: "Instagram Graph API publishing needs a Business/Creator account + Meta app review (not configured). Use manual publishing packages.", docs: "https://developers.facebook.com/docs/instagram-platform/content-publishing", test: null },
  { key: "youtube", name: "YouTube", purpose: "Publishing (Shorts), analytics", envKeys: ["YOUTUBE_ACCESS_TOKEN"], scopes: ["youtube.readonly"], supportedActions: ["channel read (connection test)"],
    manualMode: "Upload via YouTube Studio; register the URL here.", docs: "https://developers.google.com/youtube/v3",
    test: () => get("https://www.googleapis.com/youtube/v3/channels?part=id&mine=true", { authorization: `Bearer ${process.env.YOUTUBE_ACCESS_TOKEN ?? ""}` }) },
  { key: "supabase", name: "Supabase", purpose: "Postgres, Auth, Storage", envKeys: ["DATABASE_URL"], scopes: [], supportedActions: ["database"],
    manualMode: "Without DATABASE_URL the app uses a local JSON store (single machine only).", docs: "https://supabase.com/docs",
    test: async () => {
      const { db: store } = await import("./db/store");
      if (store().driver !== "postgres") return { ok: false, detail: "DATABASE_URL not set (local JSON store in use)" };
      const n = (await store().listOrgIds()).length; // real round-trip
      return { ok: true, detail: `Postgres query succeeded (${n} organizations visible)` };
    } },
  { key: "github", name: "GitHub", purpose: "Source control (dev-time)", envKeys: ["GITHUB_TOKEN"], scopes: ["repo"], supportedActions: [], manualMode: "Development tool only.", docs: "https://docs.github.com/rest",
    test: () => get("https://api.github.com/user", { authorization: `Bearer ${process.env.GITHUB_TOKEN ?? ""}`, "user-agent": "pixelspun" }) },
  { key: "vercel", name: "Vercel", purpose: "Web deployment", envKeys: ["VERCEL_TOKEN"], scopes: [], supportedActions: [], manualMode: "Deploy with the Vercel CLI/dashboard.", docs: "https://vercel.com/docs/rest-api",
    test: () => get("https://api.vercel.com/v2/user", { authorization: `Bearer ${process.env.VERCEL_TOKEN ?? ""}` }) },
  { key: "video_service", name: "Video Service (local FFmpeg)", purpose: "Probe, transcribe, render, inspect", envKeys: [], scopes: [], supportedActions: ["probe", "analyze", "render", "inspect", "transcribe (if faster-whisper installed)"],
    manualMode: "Start video-service (docker compose up video) — rendering is impossible without it.", docs: "video-service/CONTRACT.md",
    test: async () => {
      const h = await video.health();
      return { ok: h.ok, detail: `ffmpeg ${h.ffmpeg ?? "missing"} · whisper ${h.faster_whisper ? "yes" : "no"} · opencv ${h.opencv ? "yes" : "no"} · face ${h.face_detection ? "yes" : "no"}` };
    } },
  { key: "cloud_render", name: "Cloud rendering", purpose: "Overflow rendering", envKeys: [], scopes: [], supportedActions: [],
    manualMode: "Not configured: local FFmpeg only. Cloud rendering would require budget authorization.", docs: "", test: null },
];

function configured(p: ProviderDef) {
  return p.envKeys.length === 0 ? p.test !== null : p.envKeys.every((k) => !!process.env[k]);
}

export async function listIntegrations(orgId: string) {
  const rows = await db().list("integration_connections", orgId);
  return PROVIDERS.map((p) => {
    const r = rows.find((x) => x.provider === p.key);
    let status: IntegrationStatus;
    if (!p.test) status = "UNSUPPORTED";
    else if (!configured(p)) status = "NOT_CONNECTED";
    else status = r?.status === "CONNECTED" || r?.status === "ERROR" ? r.status : "ACTION_REQUIRED"; // configured but never tested
    return {
      key: p.key, name: p.name, purpose: p.purpose, status, scopes: p.scopes, supported_actions: p.supportedActions, manual_mode: p.manualMode, docs: p.docs,
      env_keys: p.envKeys, configured: configured(p), last_success_at: r?.last_success_at ?? null, last_tested_at: r?.last_tested_at ?? null,
      last_error: r?.last_error ?? null, usage_count: r?.usage_count ?? 0, disconnected: !!(r?.metadata as { disconnected?: boolean } | undefined)?.disconnected,
    };
  });
}

export async function testIntegration(orgId: string, userId: string, key: string) {
  const p = PROVIDERS.find((x) => x.key === key);
  if (!p) throw new Error("unknown provider");
  const store = db();
  let [row] = await store.list("integration_connections", orgId, { provider: key });
  row ??= await store.insert("integration_connections", { org_id: orgId, provider: key, status: "NOT_CONNECTED", scopes: p.scopes });
  const now = new Date().toISOString();
  let status: IntegrationStatus;
  let detail: string;
  if (!p.test) { status = "UNSUPPORTED"; detail = p.manualMode; }
  else if (!configured(p)) { status = "NOT_CONNECTED"; detail = `Missing ${p.envKeys.filter((k) => !process.env[k]).join(", ")}`; }
  else {
    try {
      const r = await p.test();
      status = r.ok ? "CONNECTED" : "ERROR";
      detail = r.detail;
    } catch (e) { status = "ERROR"; detail = (e as Error).message; }
  }
  await store.update("integration_connections", orgId, row.id, { status, last_tested_at: now, last_error: status === "CONNECTED" ? null : detail, ...(status === "CONNECTED" ? { last_success_at: now, usage_count: row.usage_count + 1 } : {}), metadata: { ...row.metadata, disconnected: false, last_detail: detail } });
  await audit(orgId, { type: "user", id: userId }, "integration.test", { table: "integration_connections", id: row.id }, { provider: key, status, detail });
  return { status, detail };
}

export async function disconnectIntegration(orgId: string, userId: string, key: string) {
  const store = db();
  const [row] = await store.list("integration_connections", orgId, { provider: key });
  if (row) await store.update("integration_connections", orgId, row.id, { status: "NOT_CONNECTED", encrypted_credentials: null, metadata: { ...row.metadata, disconnected: true } });
  await audit(orgId, { type: "user", id: userId }, "integration.disconnect", undefined, { provider: key });
}

export async function integrationLogs(orgId: string, key: string) {
  const logs = await db().list("audit_logs", orgId, { action: ["integration.test", "integration.disconnect"] }, { orderBy: "created_at", desc: true, limit: 200 });
  return logs.filter((l) => (l.details as { provider?: string }).provider === key).slice(0, 20);
}
