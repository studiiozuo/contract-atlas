/**
 * Static demo: answers the app's demo-mode /api calls inside the browser, using the
 * same library code as the server routes. No network requests, no keys, no Google data.
 * Live mode is unavailable here (status reports no Places key).
 */
import { parseCommand } from "@/lib/commander/parse";
import { demoWebsiteCheck, DEMO_DOMAIN } from "@/lib/demo";
import { lookupPlace } from "@/lib/gazetteer";
import { AnalystInput, analystRules } from "@/lib/analyst";
import { DEFAULT_BUDGET } from "@/lib/types";

// Storage can be blocked in sandboxed frames; fall back to memory so the app still runs.
try {
  const k = "__lr_probe";
  window.localStorage.setItem(k, "1");
  window.localStorage.removeItem(k);
} catch {
  const mem = new Map<string, string>();
  const shim = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
    key: (i: number) => [...mem.keys()][i] ?? null,
    get length() {
      return mem.size;
    },
  };
  Object.defineProperty(window, "localStorage", { value: shim, configurable: true });
}

let limits = { ...DEFAULT_BUDGET, dailyBudget: 5, monthlyBudget: 25 };

function usage() {
  const days = [];
  const now = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const pad = (n: number) => String(n).padStart(2, "0");
    days.push({ date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, cost: 0, requests: 0 });
  }
  return { today: { requests: 0, cost: 0 }, month: { requests: 0, cost: 0 }, bySku: {}, daily: days, limits, store: "memory" };
}

const ok = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const err = (status: number, code: string, error: string) => ok({ error, code }, status);

async function handle(url: URL, init?: RequestInit): Promise<Response> {
  const path = url.pathname;
  const method = (init?.method ?? "GET").toUpperCase();
  const body = () => (typeof init?.body === "string" ? JSON.parse(init.body) : {});
  await new Promise((r) => setTimeout(r, 120)); // feel like a request
  switch (path) {
    case "/api/status":
      return ok({ places: false, mapsBrowserKey: false, mapId: false, anthropic: false, anthropicModel: null, supabase: false, supabaseAdmin: false, staticDemo: true, usage: usage() });
    case "/api/budget":
      if (method === "POST") limits = { ...limits, ...body() };
      return ok(usage());
    case "/api/commander": {
      const { text } = body();
      if (typeof text !== "string" || text.trim().length < 2) return err(400, "invalid_input", "Type an instruction first.");
      return ok({ plan: parseCommand(text.slice(0, 500)), parser: "rules", note: undefined });
    }
    case "/api/geocode": {
      const q = (url.searchParams.get("q") ?? "").trim().slice(0, 200);
      return ok({ results: q.length < 2 ? [] : lookupPlace(q), source: "builtin" });
    }
    case "/api/autocomplete": {
      const q = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
      return ok({ suggestions: q.length < 3 ? [] : lookupPlace(q).map((r) => ({ label: r.label, location: r.location })), source: "builtin" });
    }
    case "/api/website-check": {
      const { url: site } = body();
      try {
        if (new URL(site).hostname.endsWith(`.${DEMO_DOMAIN}`)) return ok(demoWebsiteCheck(site));
      } catch {
        /* fallthrough */
      }
      return err(400, "invalid_argument", "This demo only checks synthetic demo websites.");
    }
    case "/api/analyst": {
      const parsed = AnalystInput.safeParse(body());
      if (!parsed.success) return err(400, "invalid_input", "Invalid input");
      return ok({ ...analystRules(parsed.data), generator: "rules (demo)" });
    }
    default:
      return err(503, "not_configured", "Live Google data isn't available in this demo. It needs the deployed app with a Places key.");
  }
}

const realFetch = window.fetch.bind(window);
window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(raw, "https://localradar.demo");
  if (url.pathname.startsWith("/api/") && (raw.startsWith("/") || url.host === "localradar.demo")) return handle(url, init);
  return realFetch(input, init);
};
