import "server-only";
import { ADAPTERS } from "./channels";
import { secretState } from "./secrets";
import { aiConfigured } from "./ai/claude";
import { db } from "./db";
import type { StoreConnection, SupplierProduct } from "./types";
import { DATA_DIR } from "./db";

export type IntegrationMode = "api" | "assisted" | "dev_mcp" | "infrastructure";
export interface IntegrationView {
  id: string;
  name: string;
  mode: IntegrationMode;
  modeLabel: string;
  status: "connected" | "configured" | "not_configured" | "error" | "assisted";
  summary: string;
  detail?: string;
  lastTestedAt?: string;
  account?: string;
  testable: boolean;
  fields: { key: string; label: string; help: string; secret: boolean; set: boolean; source: "env" | "vault" | null; hint?: string }[];
  docs: { label: string; url: string }[];
  steps: string[];
  oauth?: string;
}

const DOCS: Record<string, { label: string; url: string }[]> = {
  shopify: [
    { label: "Admin GraphQL API", url: "https://shopify.dev/docs/api/admin-graphql" },
    { label: "Custom app access tokens", url: "https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/generate-app-access-tokens-admin" },
  ],
  woocommerce: [
    { label: "WooCommerce REST API", url: "https://woocommerce.github.io/woocommerce-rest-api-docs/" },
    { label: "Generate API keys", url: "https://woocommerce.com/document/woocommerce-rest-api/" },
  ],
  etsy: [
    { label: "Etsy Open API v3", url: "https://developers.etsy.com/documentation/" },
    { label: "OAuth 2.0 (PKCE)", url: "https://developers.etsy.com/documentation/essentials/authentication" },
  ],
};
const STEPS: Record<string, string[]> = {
  shopify: ["Shopify admin → Settings → Apps and sales channels → Develop apps → Create app.", "Admin API scopes: write_products, read_products, read_orders, read_publications, write_publications, read_fulfillments.", "Install the app and copy the Admin API access token (shown once).", "Enter the store domain and token below, then Test connection.", "Optional: add an orders/create webhook to <APP_URL>/api/webhooks/shopify and set SHOPIFY_WEBHOOK_SECRET."],
  woocommerce: ["WordPress admin → WooCommerce → Settings → Advanced → REST API → Add key (Read/Write).", "Site must use HTTPS (keys are sent with Basic auth).", "Enter the site URL, consumer key and secret below, then Test connection.", "Optional: WooCommerce → Settings → Advanced → Webhooks → Order created → <APP_URL>/api/webhooks/woocommerce with a secret saved as WOO_WEBHOOK_SECRET."],
  etsy: ["Create an app at etsy.com/developers and wait for approval (personal access is limited to your own shop).", "Add <APP_URL>/api/integrations/etsy/callback as a callback URL in the app settings.", "Enter the API key and Shop ID, then click Connect Etsy (OAuth) to obtain a refresh token.", "Declare Tapstitch as a production partner in Shop Manager and enter its ID, taxonomy, shipping profile and processing profile IDs.", "Activating listings costs Etsy's listing fee — allow it in Settings before publishing live; otherwise listings are created as drafts."],
};

export async function integrationViews(): Promise<IntegrationView[]> {
  const out: IntegrationView[] = [];
  for (const a of Object.values(ADAPTERS)) {
    const conn = await db.get<StoreConnection>("store_connections", a.channel);
    const fields = await Promise.all(a.secrets.map(async (s) => ({ ...s, ...(await secretState(s.key)) })));
    const configured = await a.configured();
    out.push({
      id: a.channel,
      name: a.label,
      mode: "api",
      modeLabel: a.channel === "shopify" ? "Shopify Admin GraphQL API" : a.channel === "woocommerce" ? "WooCommerce REST API v3" : "Etsy Open API v3 + OAuth",
      status: conn?.status === "error" ? "error" : conn?.status === "verified" && configured ? "connected" : configured ? "configured" : "not_configured",
      summary: a.channel === "etsy" ? "Draft listings, image upload, activation (fee) and order receipts." : "Products with size/colour variants, images, publishing and order sync.",
      detail: conn?.detail,
      lastTestedAt: conn?.lastTestedAt,
      account: conn?.account,
      testable: true,
      fields,
      docs: DOCS[a.channel],
      steps: STEPS[a.channel],
      oauth: a.channel === "etsy" ? "/api/integrations/etsy/start" : undefined,
    });
  }
  const anth = await secretState("ANTHROPIC_API_KEY");
  const aconn = await db.get<StoreConnection>("store_connections", "anthropic");
  out.unshift({
    id: "anthropic",
    name: "Anthropic Claude API",
    mode: "api",
    modeLabel: "Messages API (runtime agents)",
    status: aconn?.status === "error" ? "error" : aconn?.status === "verified" ? "connected" : aiConfigured() ? "configured" : "not_configured",
    summary: `Concepts, copy, trend research (web search), QC spelling, CX drafts. Model: ${process.env.ANTHROPIC_MODEL ?? "newest Opus model (resolved at runtime)"}. Without a key the agents use deterministic engines.`,
    detail: aconn?.detail,
    lastTestedAt: aconn?.lastTestedAt,
    testable: true,
    fields: [{ key: "ANTHROPIC_API_KEY", label: "API key", help: "Set as a server environment variable (Vercel → Settings → Environment Variables). Not stored in the database.", secret: true, ...anth }],
    docs: [{ label: "Claude API docs", url: "https://platform.claude.com/docs" }],
    steps: ["Create a key in the Claude Console.", "Set ANTHROPIC_API_KEY in the deployment environment and redeploy.", "Optionally set ANTHROPIC_MODEL. Daily/monthly AI budgets are enforced in Settings."],
  });
  const garments = await db.list<SupplierProduct>("supplier_products");
  out.push({
    id: "tapstitch",
    name: "Tapstitch",
    mode: "assisted",
    modeLabel: "Assisted workflow (no public API verified)",
    status: "assisted",
    summary: `Tapstitch connects to Etsy, Shopify and WooCommerce through its own native store integrations. No public Tapstitch API was verified, so this app prepares print files, instructions and checklists, and you confirm each mapping. ${garments.filter((g) => g.verified).length} verified garment(s).`,
    testable: false,
    fields: [],
    docs: [{ label: "Tapstitch", url: "https://www.tapstitch.com/" }],
    steps: ["In Tapstitch, connect your stores (Integrations → Etsy / Shopify / WooCommerce).", "In this app: Fulfillment → Garment catalog — enter the exact Tapstitch product IDs, print areas and costs, then mark verified.", "For every approved design: download the print file, create the product in Tapstitch, then confirm the mapping checklist.", "Orders placed on your stores route to Tapstitch through its native integration; this app syncs orders from the stores and tracks status."],
  });
  out.push({
    id: "higgsfield",
    name: "Higgsfield",
    mode: "dev_mcp",
    modeLabel: "MCP (operator session) + assisted import",
    status: "assisted",
    summary: "Higgsfield is reachable through its MCP server in Claude Code / Claude apps (image & video generation, upscaling, background removal). It spends Higgsfield credits, so it is used on request from an operator session; results are imported here per design (Preview → Import asset).",
    testable: false,
    fields: [],
    docs: [{ label: "Higgsfield", url: "https://higgsfield.ai/" }],
    steps: ["In Claude Code with the Higgsfield MCP connected, ask for a lifestyle image or product video of a specific design (attach its mockup).", "Review cost estimates before generating.", "Import the resulting file or URL on the design's preview page — it is attached to the unapproved version or to the product's images."],
  });
  out.push({
    id: "wordpress_mcp",
    name: "WordPress.com MCP",
    mode: "dev_mcp",
    modeLabel: "MCP (operator session)",
    status: "assisted",
    summary: "Site/content management in operator sessions (pages, blog posts for SEO articles). Store products are published through the WooCommerce REST API above.",
    testable: false,
    fields: [],
    docs: [{ label: "WordPress.com MCP", url: "https://developer.wordpress.com/" }],
    steps: ["Marketing → approve a blog article → publish it from a Claude session with the WordPress MCP, or paste it into WordPress."],
  });
  const supa = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
  out.push({
    id: "supabase",
    name: "Supabase",
    mode: "infrastructure",
    modeLabel: "Postgres + Storage",
    status: supa ? "connected" : "not_configured",
    summary: supa ? "Database and asset storage use Supabase (service role, server-side only)." : `Using the local file store at ${DATA_DIR}. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY and run supabase/migrations for production.`,
    testable: false,
    fields: [
      { key: "SUPABASE_URL", label: "Project URL", help: "Environment variable", secret: false, ...(await secretState("SUPABASE_URL")) },
      { key: "SUPABASE_SERVICE_ROLE_KEY", label: "Service role key", help: "Environment variable — never exposed to the browser", secret: true, ...(await secretState("SUPABASE_SERVICE_ROLE_KEY")) },
    ],
    docs: [{ label: "Supabase docs", url: "https://supabase.com/docs" }],
    steps: ["Create a project.", "Run the SQL in supabase/migrations.", "Create a private storage bucket named 'assets'.", "Set the env vars and redeploy."],
  });
  out.push({
    id: "scheduler",
    name: "Scheduler & workers",
    mode: "infrastructure",
    modeLabel: "Vercel Cron / npm run worker",
    status: process.env.CRON_SECRET ? "configured" : "not_configured",
    summary: "Agents run from the persistent queue via Vercel Cron (/api/cron/tick), the standalone worker (npm run worker), and after each operator action — independent of any Claude Code session.",
    testable: false,
    fields: [{ key: "CRON_SECRET", label: "Cron secret", help: "Environment variable; Vercel Cron sends it as a Bearer token", secret: true, ...(await secretState("CRON_SECRET")) }],
    docs: [{ label: "Vercel Cron Jobs", url: "https://vercel.com/docs/cron-jobs" }],
    steps: ["Set CRON_SECRET.", "Vercel Hobby allows a daily cron; Pro allows frequent schedules. For continuous processing run `npm run worker` on any always-on host."],
  });
  return out;
}
