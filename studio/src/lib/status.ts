import "server-only";
import { supabaseConfigured } from "./db";
import { aiConfigured, MODEL } from "./integrations/claude";
import { braveConfigured, searchProvider } from "./integrations/search";
import { youtubeConfigured } from "./integrations/youtube";
import { emailConfigured } from "./integrations/email";
import { authEnabled } from "./auth";

export interface IntegrationRow {
  key: string;
  name: string;
  configured: boolean;
  required: "required" | "recommended" | "optional";
  envVars: string[];
  enables: string;
  docs: string;
}

/** Which credentials are present (never their values) and what each one unlocks. */
export async function integrationStatus(): Promise<{ rows: IntegrationRow[]; demoMode: boolean; searchProvider: string | null; model: string }> {
  const rows: IntegrationRow[] = [
    { key: "auth", name: "Operator password", configured: authEnabled() && Boolean(process.env.AUTH_SECRET), required: "required", envVars: ["APP_PASSWORD", "AUTH_SECRET"], enables: "Sign-in protection for every page and API route", docs: "DEPLOYMENT.md" },
    { key: "supabase", name: "Supabase PostgreSQL", configured: supabaseConfigured(), required: "required", envVars: ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"], enables: "Durable database (without it, data lives in a local JSON file that serverless hosts discard)", docs: "https://supabase.com/docs/guides/api/api-keys" },
    { key: "realtime", name: "Supabase Realtime (broadcast)", configured: supabaseConfigured() && Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL), required: "optional", envVars: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"], enables: "Instant dashboard refresh (polling every 15s is used otherwise)", docs: "https://supabase.com/docs/guides/realtime/broadcast" },
    { key: "brave", name: "Brave Search API", configured: braveConfigured(), required: "recommended", envVars: ["BRAVE_API_KEY", "BRAVE_USD_PER_QUERY"], enables: "Lead discovery, funding and buying-intent search", docs: "https://api-dashboard.search.brave.com/documentation/quickstart" },
    { key: "anthropic", name: "Claude API", configured: aiConfigured(), required: "recommended", envVars: ["ANTHROPIC_API_KEY", "ANTHROPIC_MODEL"], enables: "AI website analysis, people extraction, creative concepts, proposals, outreach writing, competitor reports; fallback web search", docs: "https://platform.claude.com/docs" },
    { key: "youtube", name: "YouTube Data API v3", configured: youtubeConfigured(), required: "optional", envVars: ["YOUTUBE_API_KEY"], enables: "Channel subscribers, upload cadence and animation detection", docs: "https://developers.google.com/youtube/v3/getting-started" },
    { key: "resend", name: "Resend (email)", configured: emailConfigured(), required: "optional", envVars: ["RESEND_API_KEY"], enables: "Sending approved outreach emails from the app (otherwise copy and send manually)", docs: "https://resend.com/docs/api-reference/emails/send-email" },
    { key: "cron", name: "Scheduler secret", configured: Boolean(process.env.CRON_SECRET), required: "required", envVars: ["CRON_SECRET"], enables: "Vercel Cron / worker access to /api/cron/tick", docs: "DEPLOYMENT.md" },
    { key: "appurl", name: "Public app URL", configured: Boolean(process.env.APP_URL), required: "recommended", envVars: ["APP_URL"], enables: "Absolute unsubscribe links in emails", docs: "DEPLOYMENT.md" },
  ];
  return { rows, demoMode: !aiConfigured() && !braveConfigured(), searchProvider: searchProvider(), model: MODEL };
}
