// Interactive demo: the real Funding Command Center UI and route handlers, running in the browser
// against a snapshot of the database. Nothing leaves the page: no email, no agents, no database writes.
import { createRoot } from "react-dom/client";
import { FundingApp } from "@/components/funding/funding-app";
import type { S } from "@/components/funding/kit";
import { compareLeads } from "@/lib/funding/engine";
import { getFundingSettings, listComms, listContacts, listDeals, listLeads, listSources, listTasks, listTransactions } from "@/lib/funding/repo";
import { headerMetrics } from "@/lib/funding/service";
import { POST as leadPost } from "@/app/api/funding/leads/[id]/route";
import { POST as leadsPost } from "@/app/api/funding/leads/route";
import { POST as dealPost } from "@/app/api/funding/deals/[id]/route";
import { POST as commPost } from "@/app/api/funding/comms/[id]/route";
import { POST as commsPost } from "@/app/api/funding/comms/route";
import { POST as settingsPost } from "@/app/api/funding/settings/route";
import { POST as agentsPost } from "./shims/agents-route";
import { db, resetDemo } from "./shims/db";
import seed from "./seed.json";

const MISSING = [
  "ANTHROPIC_API_KEY — agent research, drafting and deal prep",
  "GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_SENDER — sending approved email and reading replies",
  "CRON_SECRET — scheduled agent runs",
];

async function state() {
  const [settings, leads, contacts, deals, comms, tasks, transactions, sources, metrics] = await Promise.all([
    getFundingSettings(), listLeads(), listContacts(), listDeals(), listComms(), listTasks(), listTransactions(), listSources(), headerMetrics(),
  ]);
  return {
    settings, metrics, leads: leads.sort(compareLeads), contacts, deals,
    comms: comms.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    tasks, transactions, sources, agents: (seed as { agents: unknown[] }).agents, missingIntegrations: MISSING, storage: db.driver,
  } as unknown as S;
}

type H = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
const routes: [RegExp, H][] = [
  [/^\/api\/funding\/leads\/([^/]+)$/, leadPost as H],
  [/^\/api\/funding\/leads$/, leadsPost as unknown as H],
  [/^\/api\/funding\/deals\/([^/]+)$/, dealPost as H],
  [/^\/api\/funding\/comms\/([^/]+)$/, commPost as H],
  [/^\/api\/funding\/comms$/, commsPost as unknown as H],
  [/^\/api\/funding\/settings$/, settingsPost as unknown as H],
  [/^\/api\/funding\/agents$/, agentsPost as unknown as H],
];
const realFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const path = url.startsWith("/") ? url.split("?")[0] : null;
  if (!path?.startsWith("/api/funding")) return realFetch(input, init);
  if (path === "/api/funding/state") return new Response(JSON.stringify(await state()), { headers: { "Content-Type": "application/json" } });
  for (const [re, h] of routes) {
    const m = path.match(re);
    if (m) return h(new Request(`https://demo.local${path}`, { method: init?.method ?? "POST", headers: init?.headers, body: init?.body }), { params: Promise.resolve({ id: m[1] }) });
  }
  return new Response(JSON.stringify({ error: "Not available in the demo" }), { status: 404 });
};

document.getElementById("reset")?.addEventListener("click", () => {
  resetDemo();
  location.reload();
});
state().then((s) => createRoot(document.getElementById("root")!).render(<FundingApp initial={s} />));
