import { createPrisma } from "@sp/db";
import type { Ctx } from "../src/context.js";
import { callTool } from "../src/registry.js";

export const prisma = createPrisma();

type Route = (url: URL, init?: RequestInit) => Response | Promise<Response>;
/** A fetch that answers from a URL → handler map and records every call. Unknown URLs 404. */
export function fakeFetch(routes: Record<string, Route>) {
  const calls: string[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    calls.push(url.href);
    const key = Object.keys(routes).find((k) => url.href.startsWith(k));
    return key ? routes[key]!(url, init) : new Response("not found", { status: 404 });
  }) as typeof fetch;
  return Object.assign(fn, { calls });
}

export const html = (body: string, status = 200) =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export function makeCtx(over: Partial<Ctx> = {}): Ctx {
  return {
    prisma,
    fetch: fakeFetch({}),
    lookup: async () => ["93.184.216.34"],
    env: {},
    userAgent: "TestBot",
    ...over,
  };
}

export async function resetDb() {
  await prisma.leadEvent.deleteMany();
  await prisma.message.deleteMany();
  await prisma.score.deleteMany();
  await prisma.research.deleteMany();
  await prisma.contact.deleteMany();
  await prisma.company.deleteMany();
  await prisma.agentRun.deleteMany();
  await prisma.suppression.deleteMany();
  await prisma.settings.deleteMany();
  await prisma.settings.create({
    data: {
      studioName: "Test Studio", portfolioUrl: "https://portfolio.test", senderName: "Sam", senderEmail: "sam@studio.test",
      postalAddress: "1 Test St", icp: { industries: [], sizes: [], locations: [], notes: "" },
      offer: { services: [], priceMin: 1, priceMax: 2, currency: "USD", pitch: "" }, tone: "plain",
      followupDays: [4, 9], sendSpacingSec: { min: 90, max: 420 },
    },
  });
}

/** Call a tool and assert success, returning its data. */
export async function ok<T = any>(ctx: Ctx, name: string, args: unknown): Promise<T> {
  const r = await callTool(ctx, name, args);
  if (!r.ok) throw new Error(`${name} failed: ${r.error}`);
  return r.data as T;
}
export const call = callTool;

export const GOOD_BODY =
  "Hi Priya,\n\nYour homepage explains the approval flow in screenshots. A 60-second explainer could show it in one pass.\n\n" +
  "Recent work: {{portfolioUrl}}\n\n{{senderName}}, {{studioName}}\n{{postalAddress}}\nNot interested? {{unsubscribeUrl}}";
