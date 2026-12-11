import "server-only";
// Integration registry: what is connected, how, and what the fallback is when it isn't.
// Every adapter documents its limitation instead of pretending to work.
import { encryptionConfigured } from "./crypto";
import { grokConfig, grokConfigured, testGrok } from "./grok";
import { redisConfigured } from "./queue";
import { stripeConfigured, testStripe } from "./stripe";
import { supabaseConfigured } from "./store";

export interface IntegrationStatus {
  id: string;
  name: string;
  purpose: string;
  configured: boolean;
  mode: "official_api" | "manual" | "adapter" | "not_configured";
  envVars: string[];
  limitation: string;
  fallback: string;
  testable: boolean;
}

export function integrationStatuses(): IntegrationStatus[] {
  return [
    { id: "xai", name: "xAI Grok", purpose: "Agent intelligence", configured: grokConfigured(), mode: grokConfigured() ? "official_api" : "not_configured", envVars: ["XAI_API_KEY", "XAI_MODEL", "XAI_PRICE_INPUT_PER_M", "XAI_PRICE_OUTPUT_PER_M"], limitation: `Chat Completions at ${grokConfig().base}, model "${grokConfig().model}". Verify model id and prices at docs.x.ai before live use.`, fallback: "Demo environment uses clearly-labelled simulated drafts; live execution stops with an error.", testable: true },
    { id: "supabase", name: "Supabase Postgres", purpose: "Database, RLS, realtime", configured: supabaseConfigured(), mode: supabaseConfigured() ? "official_api" : "not_configured", envVars: ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"], limitation: "Run supabase/migrations/0002_pixelspun.sql first.", fallback: "Local JSON files under .data/ (not durable on serverless).", testable: false },
    { id: "redis", name: "Redis + BullMQ", purpose: "Persistent agent task dispatch", configured: redisConfigured(), mode: redisConfigured() ? "official_api" : "not_configured", envVars: ["REDIS_URL"], limitation: "BullMQ dispatches; the jobs table is the source of truth for attempts and leases.", fallback: "Workers poll the database queue (npm run pw:worker or the cron route).", testable: false },
    { id: "stripe", name: "Stripe", purpose: "Direct customer payments", configured: stripeConfigured(), mode: stripeConfigured() ? "official_api" : "not_configured", envVars: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"], limitation: "Payments are confirmed only by a signed checkout.session.completed webhook.", fallback: "Storefront takes quote requests; operator reconciles payments manually with a reference.", testable: true },
    { id: "fiverr", name: "Fiverr", purpose: "Gigs, orders, messages", configured: false, mode: "manual", envVars: [], limitation: "No public seller API is assumed. PixelSpun never logs in, scrapes, messages or submits on Fiverr.", fallback: "Manual import of orders/requests + approval workflow; operator posts approved content.", testable: false },
    { id: "upwork", name: "Upwork", purpose: "Jobs, proposals, contracts", configured: !!process.env.UPWORK_API_TOKEN, mode: process.env.UPWORK_API_TOKEN ? "adapter" : "manual", envVars: ["UPWORK_API_TOKEN"], limitation: "Upwork's official API requires an approved developer application; proposal submission is not automated.", fallback: "Paste listings into Opportunity Radar; submit approved proposals yourself and mark them Submitted.", testable: false },
    { id: "n8n", name: "n8n", purpose: "External workflow orchestration & email", configured: !!process.env.N8N_NOTIFY_WEBHOOK_URL, mode: process.env.N8N_NOTIFY_WEBHOOK_URL ? "adapter" : "not_configured", envVars: ["N8N_NOTIFY_WEBHOOK_URL"], limitation: "Live notifications of type approval/payment/QA/error/budget are POSTed to your webhook.", fallback: "In-app notifications only.", testable: false },
    { id: "higgsfield", name: "Higgsfield", purpose: "Creative asset generation", configured: !!process.env.HIGGSFIELD_API_KEY, mode: process.env.HIGGSFIELD_API_KEY ? "adapter" : "not_configured", envVars: ["HIGGSFIELD_API_KEY"], limitation: "Interface defined (src/lib/pw/mcp.ts); paid generation counts against the API cap and requires approval above it. Not yet wired to an endpoint.", fallback: "Creative agents produce prompts and briefs for manual generation.", testable: false },
    { id: "mcp", name: "MCP tool gateway", purpose: "Authorized external tools", configured: !!process.env.PW_MCP_SERVERS, mode: process.env.PW_MCP_SERVERS ? "adapter" : "not_configured", envVars: ["PW_MCP_SERVERS"], limitation: "Only tools listed in an agent's approved registry can be called; external tools route through policy.", fallback: "Agents work with internal tools only.", testable: false },
    { id: "crypto", name: "Credential encryption", purpose: "AES-256-GCM for stored secrets", configured: encryptionConfigured(), mode: encryptionConfigured() ? "official_api" : "not_configured", envVars: ["PW_ENCRYPTION_KEY"], limitation: "Secrets are decrypted only server-side.", fallback: "Credentials can only come from environment variables.", testable: false },
  ];
}

export async function testIntegration(id: string) {
  if (id === "xai") return grokConfigured() ? testGrok() : { ok: false, detail: "XAI_API_KEY not set" };
  if (id === "stripe") return stripeConfigured() ? testStripe() : { ok: false, detail: "STRIPE_SECRET_KEY not set" };
  return { ok: false, detail: "No live test for this integration" };
}
