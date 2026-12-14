import "server-only";
import { z } from "zod";
import { db, newId, now } from "../db";
import type { AgentConfig, AgentTask, ChannelListing, Collection, CustomerInquiry, Design, MarketingAsset, MarketingChannel, Order, Product, Trend, TrendSource } from "../types";
import { enqueue, registerHandler, getAgentConfig, allAgentConfigs } from "../agents/queue";
import { AGENTS } from "../agents/registry";
import { emit, notify } from "./events";
import { getSettings } from "./settings";
import { canSpendAi, recordExpense, designsGeneratedToday, startOfDay, spend, startOfMonth } from "./budget";
import { aiConfigured, structured, webResearch, GUARDRAILS } from "../ai/claude";
import { CATEGORIES, upcomingEvents, trendTotal } from "../engine/trends";
import { PALETTES, categoryStyle } from "../engine/concepts";
import { screenText } from "../engine/ip";
import { STYLE_INFO, FONTS } from "../art/engine";
import { getSecret } from "../secrets";
import { http } from "../channels/http";
import { createDesigns } from "./designs";
import { computeMetrics } from "./commerce";
import { milestones } from "../engine/milestones";
import { dayKey, usd } from "../format";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);

// ───────────────────────────────────────────────────────────── Trend Radar (agent 02)
async function etsyActiveCount(keyword: string): Promise<number | null> {
  const key = await getSecret("ETSY_API_KEY");
  if (!key) return null;
  try {
    const r = await http<{ count: number }>(`https://openapi.etsy.com/v3/application/listings/active?keywords=${encodeURIComponent(keyword)}&limit=1`, { headers: { "x-api-key": key }, perMinute: 30, retries: 1 });
    return r.count;
  } catch {
    return null;
  }
}
const ResearchSchema = z.object({
  trends: z.array(z.object({ title: z.string(), category: z.string(), summary: z.string(), keywords: z.array(z.string()), demand: z.number(), competition: z.number(), organic: z.number(), sourceUrls: z.array(z.string()) })),
});

registerHandler("trend.scan", async (_input, ctx) => {
  const today = new Date();
  const found: Trend[] = [];
  const existing = await db.list<Trend>("trends");
  await ctx.progress(1, 4, "Seasonal retail calendar");
  for (const { ev, peak, score } of upcomingEvents(today, 120).slice(0, 10)) {
    const cat = CATEGORIES.find((c) => c.name === ev.category)!;
    const ip = screenText(ev.title, ...ev.keywords);
    const scores = { demand: ev.demand, competition: ev.competition, audience: cat.audience, seasonality: score, profit: 65, organic: cat.organic, ipRisk: ip.status === "clear" ? 10 : 60 };
    const src: TrendSource = { kind: "calendar", label: `Seasonal retail calendar — peak ${dayKey(peak)}`, retrievedAt: now() };
    found.push({ id: `trd_${slug(ev.title)}-${peak.getUTCFullYear()}`, title: ev.title, category: ev.category, summary: `Recurring retail moment peaking ${peak.toUTCString().slice(0, 16)}. Demand/competition values are calendar heuristics until marketplace data is attached.`, keywords: ev.keywords, scores, total: trendTotal(scores), confidence: 0.45, sources: [src], researchedAt: now(), status: "new", peakWindow: { start: dayKey(new Date(peak.getTime() - ev.windowDays * 86400_000)).slice(5), end: dayKey(peak).slice(5) } });
  }
  await ctx.progress(2, 4, "Etsy marketplace competition");
  for (const t of found) {
    const n = await etsyActiveCount(t.keywords[0]);
    if (n !== null) {
      t.scores.competition = Math.min(98, Math.round(20 + Math.log10(Math.max(1, n)) * 14));
      t.total = trendTotal(t.scores);
      t.confidence = 0.6;
      t.sources.push({ kind: "etsy_api", label: `Etsy active listings for "${t.keywords[0]}": ${n.toLocaleString()}`, url: `https://www.etsy.com/search?q=${encodeURIComponent(t.keywords[0])}`, retrievedAt: now() });
    }
  }
  await ctx.progress(3, 4, "Web research");
  if (aiConfigured() && (await canSpendAi("trend_radar")).ok) {
    try {
      const res = await webResearch({ system: `You are an apparel trend analyst. ${GUARDRAILS}`, prompt: `Research emerging, commercially promising graphic T-shirt themes for the next 60 days in the US (streetwear aesthetics, Pinterest/TikTok/Google Trends coverage, Etsy demand). Today is ${dayKey()}. Focus on ORIGINAL themes that can be executed without any brand, character, team or celebrity. Cite sources.`, maxSearches: 5, effort: "low" });
      ctx.cost(res.usage.costUsd);
      await recordExpense({ category: "ai", amountUsd: res.usage.costUsd, agentId: "trend_radar", jobId: ctx.task.id, note: "Trend web research" });
      const allowed = new Set(res.sources.map((s) => s.url));
      const { data, usage } = await structured({ system: `Extract trend opportunities. Use only URLs from this list: ${[...allowed].join(" ")}. Scores are 0-100. Categories must be one of: ${CATEGORIES.map((c) => c.name).join("; ")}. ${GUARDRAILS}`, prompt: res.text.slice(0, 30000), schema: ResearchSchema, effort: "low", maxTokens: 6000 });
      ctx.cost(usage.costUsd);
      await recordExpense({ category: "ai", amountUsd: usage.costUsd, agentId: "trend_radar", jobId: ctx.task.id, note: "Trend extraction" });
      for (const r of data.trends) {
        const urls = r.sourceUrls.filter((u) => allowed.has(u)); // source verification: drop invented URLs
        if (!urls.length) continue;
        const ip = screenText(r.title, r.summary, ...r.keywords);
        if (ip.status === "flagged") continue;
        const cat = CATEGORIES.find((c) => c.name === r.category) ?? CATEGORIES[10];
        const scores = { demand: r.demand, competition: r.competition, audience: cat.audience, seasonality: 60, profit: 65, organic: r.organic, ipRisk: ip.status === "review" ? 45 : 15 };
        found.push({ id: `trd_${slug(r.title)}`, title: r.title, category: cat.name, summary: r.summary, keywords: r.keywords.slice(0, 8), scores, total: trendTotal(scores), confidence: Math.min(0.75, 0.4 + urls.length * 0.1), sources: urls.map((u) => ({ kind: "web_research" as const, label: res.sources.find((s) => s.url === u)?.title ?? u, url: u, retrievedAt: now() })), researchedAt: now(), status: "new" });
      }
    } catch (e) {
      await emit({ agentId: "trend_radar", type: "trend.research_error", level: "warn", message: `Web research skipped: ${e instanceof Error ? e.message : e}` });
    }
  }
  await ctx.progress(4, 4, "Saving");
  let added = 0;
  for (const t of found) {
    const prev = existing.find((x) => x.id === t.id);
    if (!prev) added++;
    await db.upsert("trends", prev ? { ...t, status: prev.status, collectionId: prev.collectionId } : t);
  }
  const top = found.sort((a, b) => b.total - a.total)[0];
  if (added) await emit({ agentId: "trend_radar", taskId: ctx.task.id, type: "trend.discovered", level: "success", message: `${added} new trend(s) discovered${top ? ` — top: ${top.title} (${top.total})` : ""}`, entity: top ? { kind: "trend", id: top.id } : undefined, href: "/trends" });
  return { found: found.length, added };
});

// ───────────────────────────────────────────────────────────── Collection Strategist (agent 03)
const CollectionSchema = z.object({ name: z.string(), description: z.string(), branding: z.string(), paletteName: z.string(), palette: z.array(z.string()), concepts: z.array(z.string()) });
export async function planCollection(input: { category: string; trendId?: string; name?: string; custom?: boolean }, cost?: (n: number) => void) {
  const trend = input.trendId ? await db.get<Trend>("trends", input.trendId) : null;
  const style = categoryStyle(input.category);
  const pal = PALETTES[Math.floor(Math.random() * PALETTES.length)];
  const fontMap: Record<string, string> = { block: FONTS.block, italic: `${FONTS.italic} Italic`, serif: FONTS.serif, heritage: FONTS.heritage, classic: FONTS.classic, mono: FONTS.mono, sans: FONTS.sans };
  let c: Collection = {
    id: newId("col_"),
    name: input.name ?? `${input.category.split(" ")[0]} ${["Archive", "Society", "Supply", "Club", "Edition"][Math.floor(Math.random() * 5)]}`,
    category: input.category,
    description: trend ? `Built around "${trend.title}". ${trend.summary}` : `A cohesive ${input.category.toLowerCase()} capsule.`,
    branding: `${STYLE_INFO[style].label} direction: confident, original, screen-print friendly. Max 3 inks.`,
    palette: { name: pal.name, colors: pal.colors },
    typography: { display: style === "vintage_collegiate" ? fontMap.serif : style === "outdoor_heritage" ? fontMap.heritage : style === "finance_type" ? fontMap.mono : fontMap.block, secondary: fontMap.sans, notes: "Bundled OFL fonts — licensed for commercial print." },
    concepts: [],
    trendId: trend?.id,
    custom: !!input.custom,
    createdAt: now(),
  };
  if (aiConfigured() && (await canSpendAi("collection_strategist")).ok) {
    try {
      const { data, usage } = await structured({ system: `You are a streetwear collection strategist. ${GUARDRAILS}`, prompt: `Plan an original apparel capsule for category "${input.category}"${trend ? ` based on trend "${trend.title}": ${trend.summary}` : ""}${input.name ? ` named "${input.name}"` : ""}. Palette: 3 hex ink colours. 6 concise design concepts (headline ideas).`, schema: CollectionSchema, effort: "low", maxTokens: 3000 });
      cost?.(usage.costUsd);
      await recordExpense({ category: "ai", amountUsd: usage.costUsd, agentId: "collection_strategist", note: `Collection ${data.name}` });
      const pals = data.palette.filter((h) => /^#[0-9a-f]{6}$/i.test(h));
      c = { ...c, name: input.name ?? data.name, description: data.description, branding: data.branding, palette: pals.length >= 2 ? { name: data.paletteName, colors: pals.slice(0, 3) } : c.palette, concepts: data.concepts.filter((x) => screenText(x).status !== "flagged").slice(0, 8) };
    } catch {
      /* template plan stays */
    }
  }
  await db.upsert("collections", c);
  if (trend) await db.upsert("trends", { ...trend, collectionId: c.id, status: "in_production" });
  await emit({ agentId: "collection_strategist", type: "collection.created", level: "success", message: `Collection planned: ${c.name}`, entity: { kind: "collection", id: c.id }, href: `/collections/${c.id}` });
  return c;
}
registerHandler("collection.plan", async (input, ctx) => {
  const c = await planCollection(input as { category: string; trendId?: string; name?: string }, ctx.cost);
  return { collectionId: c.id };
});

// ───────────────────────────────────────────────────────────── Organic Marketing (agent 10)
const MarketingSchema = z.object({ items: z.array(z.object({ channel: z.enum(["tiktok", "pinterest", "youtube_shorts", "blog", "email", "seo"]), format: z.string(), title: z.string(), body: z.string(), hashtags: z.array(z.string()) })) });
function utm(url: string, source: string, campaign: string) {
  const u = new URL(url);
  u.searchParams.set("utm_source", source);
  u.searchParams.set("utm_medium", "organic");
  u.searchParams.set("utm_campaign", campaign);
  return u.toString();
}
export async function generateMarketing(productId: string, cost?: (n: number) => void) {
  const p = await db.get<Product>("products", productId);
  if (!p) throw new Error("Product not found");
  const live = (await db.list<ChannelListing>("channel_listings")).find((l) => l.productId === p.id && l.status === "live" && l.liveUrl);
  const campaign = slug(p.name);
  let items: { channel: MarketingChannel; format: string; title: string; body: string; hashtags: string[] }[] = [
    { channel: "tiktok", format: "Design reveal video script (15s)", title: `${p.name} — reveal`, body: `HOOK (0-2s): Close-up of the print being pulled off the press.\nREVEAL (2-8s): Flip the tee to show the full ${p.printLocations[0]} graphic.\nDETAIL (8-12s): Slow pan across the texture.\nCTA (12-15s): "New drop — link in bio."`, hashtags: ["graphictee", "streetwear", "newdrop", "ootd"] },
    { channel: "pinterest", format: "Product pin", title: `${p.name} Graphic Tee`, body: `${p.description.split("\n")[0]}\nAvailable in ${p.colors.map((c) => c.name).join(", ")}.`, hashtags: p.seoKeywords.slice(0, 5) },
    { channel: "youtube_shorts", format: "Outfit inspiration short", title: `3 ways to style ${p.name}`, body: "1) Relaxed: tee + straight denim + white sneakers.\n2) Layered: open overshirt + cargo pants.\n3) Weekend: tee + shorts + cap.\nEnd card: product link.", hashtags: ["outfitideas", "graphictee"] },
    { channel: "blog", format: "SEO article outline", title: `How we designed ${p.name}`, body: `H2: The idea\nH2: From sketch to print file (${p.printLocations[0]} print, 300 DPI)\nH2: Styling it\nH2: Sizing guide\nCTA: Shop the tee.`, hashtags: [] },
    { channel: "email", format: "Launch email (consenting subscribers only)", title: `New drop: ${p.name}`, body: `Subject: Just dropped — ${p.name}\nPreview: An original graphic, printed to order.\n\nBody: Meet ${p.name}. ${p.description.split("\n")[0]}\n[Shop now]\n\nYou receive this because you opted in. Unsubscribe anytime.`, hashtags: [] },
  ];
  if (aiConfigured() && (await canSpendAi("marketing")).ok) {
    try {
      const { data, usage } = await structured({ system: `You are an organic social marketer for an original graphic-tee brand. No paid ads. No fake reviews or claims. ${GUARDRAILS}`, prompt: `Product: ${p.name}. Description: ${p.description}. Keywords: ${p.seoKeywords.join(", ")}. Create: 1 TikTok design reveal script, 1 TikTok behind-the-scenes script, 2 Pinterest pins, 1 YouTube Shorts outfit inspiration, 1 SEO blog article outline with H2s, 1 launch email for consenting subscribers.`, schema: MarketingSchema, effort: "low", maxTokens: 6000 });
      cost?.(usage.costUsd);
      await recordExpense({ category: "ai", amountUsd: usage.costUsd, agentId: "marketing", note: `Content for ${p.id}` });
      items = data.items;
    } catch {
      /* templates stay */
    }
  }
  const created: MarketingAsset[] = [];
  for (const it of items) {
    const a: MarketingAsset = { id: newId("mkt_"), productId: p.id, designId: p.designId, channel: it.channel, format: it.format, title: it.title, body: it.body, hashtags: it.hashtags, link: live?.liveUrl ? utm(live.liveUrl, it.channel, campaign) : undefined, mediaAssetIds: p.imageAssetIds.slice(0, 2), status: "pending_approval", createdAt: now(), generatedBy: aiConfigured() ? "claude" : "template" };
    await db.upsert("marketing_assets", a);
    created.push(a);
  }
  await emit({ agentId: "marketing", type: "marketing.generated", level: "success", message: `${created.length} marketing assets drafted for ${p.name}${live ? "" : " (no live URL yet — links added after publishing)"}`, entity: { kind: "product", id: p.id }, href: "/marketing" });
  return created;
}
registerHandler("marketing.generate", async (input, ctx) => ({ count: (await generateMarketing((input as { productId: string }).productId, ctx.cost)).length }));
registerHandler("marketing.daily", async () => {
  const assets = await db.list<MarketingAsset>("marketing_assets");
  const products = (await db.list<Product>("products")).filter((p) => p.status === "published" && !assets.some((a) => a.productId === p.id));
  for (const p of products.slice(0, 5)) await enqueue("marketing.generate", { productId: p.id }, { idempotencyKey: `mkt:${p.id}`, entity: { kind: "product", id: p.id }, label: `Content for ${p.name}` });
  return { queued: Math.min(5, products.length) };
});

// ───────────────────────────────────────────────────────────── Sales Intelligence (agent 11)
export async function salesSummary() {
  const orders = (await db.list<Order>("orders")).filter((o) => !o.demo && o.status !== "cancelled");
  const products = await db.list<Product>("products");
  const designs = await db.list<Design>("designs");
  const by = <K extends string>(key: (i: { o: Order; it: Order["items"][number] }) => K | undefined) => {
    const m = new Map<string, { units: number; revenue: number }>();
    for (const o of orders) for (const it of o.items) {
      const k = key({ o, it });
      if (!k) continue;
      const v = m.get(k) ?? { units: 0, revenue: 0 };
      v.units += it.quantity;
      v.revenue += it.quantity * it.unitPrice;
      m.set(k, v);
    }
    return [...m.entries()].map(([k, v]) => ({ key: k, ...v })).sort((a, b) => b.units - a.units);
  };
  const byDesign = by(({ it }) => it.designId).map((r) => ({ ...r, name: designs.find((d) => d.id === r.key)?.name ?? r.key }));
  const byCollection = by(({ it }) => products.find((p) => p.id === it.productId)?.collectionId ?? (it.productId ? "uncollected" : undefined));
  const byColor = by(({ it }) => it.color);
  const byChannel = by(({ o }) => o.channel);
  const revenue = orders.filter((o) => o.status !== "refunded").reduce((a, o) => a + o.total, 0);
  const refunds = orders.filter((o) => o.status === "refunded").length;
  const contributionTotal = orders.filter((o) => o.status !== "refunded").reduce((a, o) => a + o.items.reduce((s, it) => {
    const p = products.find((x) => x.id === it.productId);
    return s + (p ? it.quantity * (it.unitPrice - p.productionCost - p.shippingCost - (it.unitPrice * p.feesPct) / 100) : 0);
  }, 0), 0);
  return { orders: orders.length, revenue, aov: orders.length ? revenue / orders.length : 0, refunds, refundRate: orders.length ? refunds / orders.length : 0, contributionTotal, byDesign, byCollection, byColor, byChannel };
}
registerHandler("sales.analyze", async (_i, ctx) => {
  await ctx.progress(1, 2, "Computing metrics");
  await computeMetrics();
  const s = await salesSummary();
  const recs: string[] = [];
  if (!s.orders) recs.push("No real orders yet. Priority: publish approved products and run organic content daily.");
  for (const d of s.byDesign.slice(0, 3)) recs.push(`"${d.name}" sold ${d.units} unit(s) — generate 3 original variations in the same style.`);
  if (s.byColor[0]) recs.push(`Best garment colour: ${s.byColor[0].key} — default new products to it.`);
  for (const d of s.byDesign.slice(0, 2)) {
    const design = await db.get<Design>("designs", d.key);
    if (design) await notify({ kind: "milestone", title: `Winning design: ${design.name}`, body: `${d.units} units sold. Recommended: create original variations.`, links: [{ label: "Open design", href: `/designs/${design.id}` }] });
  }
  await emit({ agentId: "sales_intel", taskId: ctx.task.id, type: "sales.analyzed", level: "info", message: `Sales analyzed: ${s.orders} orders, ${usd(s.revenue)} revenue. ${recs[0] ?? ""}`, href: "/analytics" });
  return { ...s, recommendations: recs };
});

// ───────────────────────────────────────────────────────────── COO (agent 01)
export async function executiveReport() {
  const [designs, products, tasks, orders, listings] = await Promise.all([db.list<Design>("designs"), db.list<Product>("products"), db.list<AgentTask>("agent_tasks"), db.list<Order>("orders"), db.list<ChannelListing>("channel_listings")]);
  const since = startOfDay().toISOString();
  const real = orders.filter((o) => !o.demo);
  const today = real.filter((o) => o.createdAt >= since);
  const s = await getSettings();
  const pending = designs.filter((d) => d.status === "pending_approval").length;
  const failedToday = tasks.filter((t) => t.status === "failed" && (t.finishedAt ?? "") >= since);
  const bottlenecks: string[] = [];
  if (pending > 40) bottlenecks.push(`${pending} designs waiting for approval — approvals are the bottleneck; generation slowed.`);
  const unmapped = products.filter((p) => p.status === "supplier_mapping").length;
  if (unmapped > 5) bottlenecks.push(`${unmapped} products waiting for Tapstitch mapping.`);
  const ready = products.filter((p) => p.status === "ready_to_publish").length;
  if (ready > 0) bottlenecks.push(`${ready} product(s) ready to publish.`);
  if (failedToday.length) bottlenecks.push(`${failedToday.length} task(s) failed today.`);
  const exceptions = real.filter((o) => o.status === "exception").length;
  if (exceptions) bottlenecks.push(`${exceptions} order exception(s) need attention.`);
  const aiToday = await spend({ since: startOfDay(), categories: ["ai", "generation"] });
  const aiMonth = await spend({ since: startOfMonth(), categories: ["ai", "generation"] });
  const ms = milestones({ approvedDesigns: designs.filter((d) => d.approvedVersionId && !d.demo).length, liveProducts: listings.filter((l) => l.status === "live" && !l.demo).length, avgDailyOrders7d: real.filter((o) => Date.now() - new Date(o.createdAt).getTime() < 7 * 86400_000).length / 7, bestDayOrders: 0, revenueToDate: real.reduce((a, o) => a + o.total, 0), orders7d: 0 });
  const next = ms.find((m) => !m.reached);
  return {
    date: dayKey(),
    ordersToday: today.length,
    revenueToday: today.reduce((a, o) => a + o.total, 0),
    targetDaily: s.dailyOrderTarget,
    designsToday: designs.filter((d) => d.createdAt >= since && !d.demo).length,
    approvedTotal: designs.filter((d) => d.approvedVersionId && !d.demo).length,
    pendingApprovals: pending,
    liveListings: listings.filter((l) => l.status === "live").length,
    aiSpendToday: aiToday,
    aiSpendMonth: aiMonth,
    nextMilestone: next ? `${next.title} — ${next.pct.toFixed(0)}%` : "All milestones reached",
    bottlenecks,
  };
}
registerHandler("coo.report", async () => {
  const r = await executiveReport();
  await notify({ kind: "system", title: `Executive report ${r.date}`, body: `Orders today ${r.ordersToday}/${r.targetDaily} · Revenue ${usd(r.revenueToday)} · Designs today ${r.designsToday} · Pending approvals ${r.pendingApprovals} · Live listings ${r.liveListings} · AI spend ${usd(r.aiSpendToday)} today / ${usd(r.aiSpendMonth)} month · Next: ${r.nextMilestone}${r.bottlenecks.length ? ` · Bottlenecks: ${r.bottlenecks.join(" ")}` : ""}`, links: [{ label: "Executive overview", href: "/" }] });
  return r as unknown as Record<string, unknown>;
});
registerHandler("coo.daily_cycle", async (_input, ctx) => {
  const s = await getSettings();
  const cfg = await getAgentConfig("coo");
  await ctx.progress(1, 5, "Checking agent health");
  // Pause failing workflows: an agent with ≥3 failed tasks in 24h is paused and the operator notified.
  const tasks = await db.list<AgentTask>("agent_tasks");
  const dayAgo = new Date(Date.now() - 86400_000).toISOString();
  for (const a of AGENTS) {
    if (a.id === "coo") continue;
    const fails = tasks.filter((t) => t.agentId === a.id && t.status === "failed" && (t.finishedAt ?? "") >= dayAgo).length;
    const c = await getAgentConfig(a.id);
    if (fails >= 3 && c.status === "active") {
      await db.upsert("agents", { ...c, status: "paused", updatedAt: now() } satisfies AgentConfig);
      await emit({ agentId: "coo", type: "agent.paused", level: "warn", message: `COO paused ${a.name}: ${fails} failures in 24h`, entity: { kind: "agent", id: a.id }, href: `/agents/${a.id}` });
      await notify({ kind: "system", title: `${a.name} paused`, body: `${fails} failed tasks in 24 hours. Review errors and resume.`, links: [{ label: "Agent", href: `/agents/${a.id}` }] });
    }
  }
  await ctx.progress(2, 5, "Trend scan");
  const scannedToday = tasks.some((t) => t.kind === "trend.scan" && t.createdAt >= startOfDay().toISOString());
  if (!scannedToday) await enqueue("trend.scan", {}, { idempotencyKey: `trend:${dayKey()}`, label: "Morning trend scan" });
  await ctx.progress(3, 5, "Planning design production");
  const designs = await db.list<Design>("designs");
  const pending = designs.filter((d) => d.status === "pending_approval").length;
  const perCycle = Number(cfg.settings.designsPerCycle ?? 12);
  const room = Math.max(0, s.budgets.designsPerDay - (await designsGeneratedToday()));
  const throttle = pending > 40 ? 0 : pending > 20 ? 0.5 : 1; // don't outrun the approver
  const toMake = Math.floor(Math.min(perCycle, room) * throttle);
  const trends = (await db.list<Trend>("trends")).filter((t) => t.status !== "dismissed" && t.scores.ipRisk < 50).sort((a, b) => b.total - a.total).slice(0, 3);
  let made = 0;
  if (toMake > 0 && s.permissions.allowAiGeneration && trends.length) {
    const each = Math.max(1, Math.floor(toMake / trends.length));
    for (const t of trends) {
      const r = await createDesigns({ count: each, trendId: t.id, actor: "COO agent" }).catch(() => null);
      made += r?.designs.length ?? 0;
    }
  }
  await ctx.progress(4, 5, "Publishing & content");
  await enqueue("marketing.daily", {}, { idempotencyKey: `mktd:${dayKey()}`, label: "Daily content run" });
  await enqueue("orders.sync", {}, { idempotencyKey: `sync:${new Date().toISOString().slice(0, 13)}`, label: "Order sync" });
  await ctx.progress(5, 5, "Report");
  await enqueue("coo.report", {}, { idempotencyKey: `report:${dayKey()}`, label: "Executive report" });
  await emit({ agentId: "coo", taskId: ctx.task.id, type: "coo.cycle", level: "info", message: `Daily cycle: ${made} designs queued (throttle ${Math.round(throttle * 100)}%, ${pending} awaiting approval)`, href: "/agents" });
  return { designsQueued: made, pending, throttle };
});

// ───────────────────────────────────────────────────────────── Customer Experience (agent 12)
const CxSchema = z.object({ category: z.enum(["order_status", "shipping", "sizing", "returns", "damaged", "availability", "refund", "dispute", "other"]), reply: z.string(), escalate: z.boolean(), reason: z.string() });
const ESCALATE = new Set(["refund", "dispute", "damaged"]);
function ruleCategory(text: string): CustomerInquiry["category"] {
  const t = text.toLowerCase();
  if (/chargeback|dispute|paypal claim|fraud/.test(t)) return "dispute";
  if (/refund|money back/.test(t)) return "refund";
  if (/damag|torn|defect|misprint|wrong item/.test(t)) return "damaged";
  if (/return|exchange/.test(t)) return "returns";
  if (/size|fit|chest|length|small|large/.test(t)) return "sizing";
  if (/track|ship|deliver|arrive/.test(t)) return "shipping";
  if (/where is|status|order/.test(t)) return "order_status";
  if (/stock|available|restock/.test(t)) return "availability";
  return "other";
}
registerHandler("cx.triage", async (_i, ctx) => {
  const inbox = (await db.list<CustomerInquiry>("customer_inquiries")).filter((q) => q.status === "new");
  let n = 0;
  for (const q of inbox) {
    await ctx.progress(n, inbox.length, q.subject);
    const order = q.orderId ? await db.get<Order>("orders", q.orderId) : null;
    const orderCtx = order ? `Order ${order.number}: status ${order.status}${order.tracking[0]?.number ? `, tracking ${order.tracking[0].carrier ?? ""} ${order.tracking[0].number}` : ", no tracking yet"}.` : "No order linked.";
    let category = ruleCategory(`${q.subject} ${q.message}`);
    let reply = category === "sizing" ? "Thanks for asking! Our tees run true to size — the size chart on the product page lists chest and length in inches. If you're between sizes, size up for a relaxed fit." : category === "shipping" || category === "order_status" ? `Thanks for reaching out! ${order ? `Your order ${order.number} is currently ${order.status.replace("_", " ")}.${order.tracking[0]?.number ? ` Tracking: ${order.tracking[0].number}.` : " Each tee is printed to order; you'll get tracking as soon as it ships."}` : "Could you share your order number so we can look it up?"}` : "Thanks for your message — we're looking into this and will get back to you shortly.";
    let reason = ESCALATE.has(category) ? `${category} requests are always handled by the operator` : "";
    if (aiConfigured() && (await canSpendAi("customer_experience", true)).ok) {
      try {
        const { data, usage } = await structured({ system: `You draft customer-service replies for a print-on-demand T-shirt shop. Be warm and brief. Never promise refunds, discounts or dates you don't know. Never ask for or repeat personal data. ${GUARDRAILS}`, prompt: `Inquiry subject: ${q.subject}\nMessage: ${q.message}\nContext: ${orderCtx}`, schema: CxSchema, effort: "low", maxTokens: 2000 });
        ctx.cost(usage.costUsd);
        await recordExpense({ category: "ai", amountUsd: usage.costUsd, agentId: "customer_experience", note: `CX ${q.id}` });
        category = data.category;
        reply = data.reply;
        if (data.escalate) reason = data.reason;
      } catch {
        /* rule draft stays */
      }
    }
    const escalate = ESCALATE.has(category) || !!reason;
    await db.upsert("customer_inquiries", { ...q, category, draftReply: reply, status: escalate ? "escalated" : "drafted", escalationReason: escalate ? reason || "Sensitive request" : undefined });
    if (escalate) await notify({ kind: "system", title: `Escalated: ${q.subject}`, body: reason || category, links: [{ label: "Customer inbox", href: "/orders?tab=inbox" }] });
    n++;
  }
  if (n) await emit({ agentId: "customer_experience", taskId: ctx.task.id, type: "cx.triaged", level: "info", message: `${n} customer inquiries triaged`, href: "/orders?tab=inbox" });
  return { triaged: n };
});

export { allAgentConfigs };
