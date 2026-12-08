import "server-only";
import { db } from "../../db";
import type { AwardRecord, Opportunity } from "../../types";
import { searchAwards, spendingByCategory, spendingOverTime, predictRenewals } from "../../sources/usaspending";
import { defaultFinancialInputs } from "../../engine/financial";
import { addFinding, profileSummary, requireOpportunity, type Handler } from "../context";

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const yearsAgo = (n: number) => new Date(Date.now() - n * 365 * 86_400_000);

const awardsRefresh: Handler = async (input, ctx) => {
  const { profile } = await profileSummary();
  const naics = (input.naics as string[] | undefined) ?? profile.naicsCodes;
  if (!naics.length) throw new Error("Add NAICS codes to the company profile first");
  const years = Number(input.years ?? 3);
  const all: AwardRecord[] = [];
  for (const code of naics.slice(0, 6)) {
    const rows = await searchAwards({ naics: [code], startDate: ymd(yearsAgo(years)), endDate: ymd(new Date()) }, 100);
    ctx.log("info", `NAICS ${code}: ${rows.length} awards`);
    all.push(...rows);
  }
  await db.upsertMany("awards", all);
  let predicted = 0;
  for (const { award } of predictRenewals(all, 18)) {
    const id = `pred-${award.id}`;
    if (await db.get("opportunities", id)) continue;
    const now = new Date().toISOString();
    const opp: Opportunity = {
      id,
      title: `Predicted recompete: ${award.description?.slice(0, 90) ?? award.awardId}`,
      buyer: award.agency,
      subAgency: award.subAgency,
      buyerType: /defense|army|navy|air force/i.test(award.agency) ? "defense" : "federal",
      category: award.naics ? `NAICS ${award.naics}` : "Historical award",
      naics: award.naics,
      noticeType: "forecast",
      verificationClass: "predicted",
      status: "unknown",
      deadline: undefined,
      description: `PREDICTION based on historical award ${award.awardId} to ${award.recipient} ($${Math.round(award.amount).toLocaleString()}), period of performance ending ${award.endDate}. A follow-on may or may not be competed.`,
      source: "usaspending.gov",
      sourceUrl: award.sourceUrl,
      discoveredAt: now,
      discoveredBy: ctx.run.agentId,
      publishedValue: { amount: award.amount, basis: "published_award", note: "Prior award value, not a future contract value" },
      financial: defaultFinancialInputs(),
      signals: { competition: "unknown", incumbentKnown: true },
      requirements: [],
      documents: [],
      tasks: [],
      audit: [{ at: now, actor: ctx.run.agentId, action: "predicted", detail: `From award ${award.awardId}` }],
    };
    await db.upsert("opportunities", opp);
    predicted++;
    await addFinding(ctx, {
      kind: "award",
      title: `Potential renewal window: ${award.recipient}`,
      detail: `${award.agency}: award ${award.awardId} ($${Math.round(award.amount).toLocaleString()}) ends ${award.endDate}.`,
      opportunityId: id,
      sources: [{ label: "USAspending", url: award.sourceUrl }],
      isPrediction: true,
    });
  }
  return { output: { awards: all.length, predicted } };
};

const primes: Handler = async (input, ctx) => {
  const { profile } = await profileSummary();
  const naics = (input.naics as string[] | undefined) ?? profile.naicsCodes;
  if (!naics.length) throw new Error("Add NAICS codes to the company profile first");
  const rows = await searchAwards({ naics: naics.slice(0, 6), startDate: ymd(yearsAgo(2)), endDate: ymd(new Date()) }, 100);
  await db.upsertMany("awards", rows);
  const by = new Map<string, { total: number; count: number; agencies: Set<string>; top: AwardRecord }>();
  for (const r of rows) {
    const e = by.get(r.recipient) ?? { total: 0, count: 0, agencies: new Set(), top: r };
    e.total += r.amount;
    e.count++;
    e.agencies.add(r.agency);
    if (r.amount > e.top.amount) e.top = r;
    by.set(r.recipient, e);
  }
  const ranked = [...by].sort((a, b) => b[1].total - a[1].total).slice(0, 10);
  for (const [name, e] of ranked) {
    await addFinding(ctx, {
      kind: "subcontract",
      title: `Teaming target: ${name}`,
      detail: `${e.count} award(s), $${Math.round(e.total).toLocaleString()} in your NAICS over 2 years; agencies: ${[...e.agencies].slice(0, 3).join(", ")}. Check the prime's supplier/small-business liaison page for subcontracting registration.`,
      sources: [{ label: `Largest award ${e.top.awardId}`, url: e.top.sourceUrl }],
    });
  }
  return { output: { primes: ranked.map(([n, e]) => ({ name: n, total: e.total, count: e.count })) } };
};

const competition: Handler = async (input, ctx) => {
  const opp = await requireOpportunity(input);
  if (!opp.naics) throw new Error("Opportunity has no NAICS code");
  const rows = await searchAwards({ naics: [opp.naics], agencyName: opp.buyerType === "federal" || opp.buyerType === "defense" ? opp.buyer : undefined, startDate: ymd(yearsAgo(3)), endDate: ymd(new Date()) }, 100);
  const recipients = new Map<string, number>();
  for (const r of rows) recipients.set(r.recipient, (recipients.get(r.recipient) ?? 0) + r.amount);
  const total = [...recipients.values()].reduce((a, b) => a + b, 0);
  const topShare = total > 0 ? Math.max(...recipients.values()) / total : 0;
  const n = recipients.size;
  const level = rows.length < 3 ? "unknown" : n >= 10 ? "high" : n >= 4 ? "medium" : "low";
  opp.signals = { ...opp.signals, competition: level, incumbentKnown: topShare > 0.5, buyerRepeatAwards: rows.length };
  opp.audit.push({ at: new Date().toISOString(), actor: ctx.run.agentId, action: "competition assessed", detail: `${n} recipients, top share ${(topShare * 100).toFixed(0)}%` });
  await db.upsert("opportunities", opp);
  await addFinding(ctx, {
    kind: "market",
    title: `Competition for ${opp.title}: ${level}`,
    detail: `${rows.length} historical awards (3y) in NAICS ${opp.naics}${opp.buyerType === "federal" || opp.buyerType === "defense" ? ` at ${opp.buyer}` : ""}; ${n} distinct recipients; largest holds ${(topShare * 100).toFixed(0)}% of dollars.`,
    opportunityId: opp.id,
    sources: rows.slice(0, 3).map((r) => ({ label: `${r.recipient} ${r.awardId}`, url: r.sourceUrl })),
  });
  return { output: { level, recipients: n, topShare } };
};

const trends: Handler = async (input, ctx) => {
  const { profile } = await profileSummary();
  const naics = (input.naics as string[] | undefined) ?? profile.naicsCodes;
  const f = { naics: naics.length ? naics.slice(0, 6) : undefined, startDate: ymd(yearsAgo(5)), endDate: ymd(new Date()) };
  const [overTime, agencies, recipients, states] = await Promise.all([
    spendingOverTime(f),
    spendingByCategory("awarding_agency", f, 10),
    spendingByCategory("recipient", f, 10),
    spendingByCategory("state_territory", f, 15),
  ]);
  // Simple linear trend on complete fiscal years -> labelled prediction.
  const complete = overTime.slice(0, -1);
  let forecast: { fiscalYear: string; amount: number } | null = null;
  if (complete.length >= 3) {
    const n = complete.length;
    const xs = complete.map((_, i) => i);
    const ys = complete.map((r) => r.amount);
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
    forecast = { fiscalYear: String(Number(complete[n - 1].fiscalYear) + 1), amount: Math.max(0, my + slope * (n - mx)) };
  }
  const snapshot = { id: "market-snapshot", generatedAt: new Date().toISOString(), naics: f.naics ?? [], overTime, agencies, recipients, states, forecast };
  await db.upsert("settings", snapshot);
  await addFinding(ctx, {
    kind: "market",
    title: "Market spending trends refreshed",
    detail: forecast
      ? `PREDICTION: linear trend suggests ~$${Math.round(forecast.amount / 1e6).toLocaleString()}M in FY${forecast.fiscalYear} for your NAICS codes (simple extrapolation, low confidence).`
      : "Not enough complete fiscal years for a trend estimate.",
    sources: [{ label: "USAspending.gov", url: "https://www.usaspending.gov/search" }],
    isPrediction: true,
  });
  return { output: snapshot };
};

export const intelHandlers = {
  "award-intel": { awards: awardsRefresh },
  "subcontract-intel": { primes },
  "competitive-intel": { assess: competition },
  "market-forecast": { trends },
};
