import "server-only";
import { db } from "../../db";
import type { Opportunity } from "../../types";
import { searchSam, normalizeSamNotice, isDefense, type SamNotice } from "../../sources/sam";
import { getSamFeed, profileMatch } from "../../sources/feed";
import { addFinding, profileSummary, type AgentContext, type Handler } from "../context";

/** Merge an imported record into an existing one without clobbering the founder's analysis. */
async function mergeImported(ctx: AgentContext, incoming: Opportunity): Promise<"new" | "updated" | "unchanged"> {
  const existing = await db.get<Opportunity>("opportunities", incoming.id);
  if (!existing) {
    await db.upsert("opportunities", { ...incoming, pipelineStage: "Discovered", pipelineEnteredAt: incoming.discoveredAt });
    return "new";
  }
  const changes: string[] = [];
  if (existing.deadline !== incoming.deadline) changes.push(`deadline ${existing.deadline ?? "none"} → ${incoming.deadline ?? "none"}`);
  if (existing.title !== incoming.title) changes.push("title changed");
  if (existing.status !== incoming.status) changes.push(`status ${existing.status} → ${incoming.status}`);
  const knownUrls = new Set(existing.documents.map((d) => d.url));
  const newDocs = incoming.documents.filter((d) => !knownUrls.has(d.url));
  if (newDocs.length) changes.push(`${newDocs.length} new document(s)`);
  const merged: Opportunity = {
    ...existing,
    title: incoming.title,
    deadline: incoming.deadline,
    status: incoming.status,
    verificationClass: incoming.verificationClass,
    setAside: incoming.setAside,
    lastVerifiedAt: incoming.lastVerifiedAt,
    documents: [...existing.documents, ...newDocs],
    signals: { ...existing.signals, restricted: incoming.signals.restricted, restrictedReason: incoming.signals.restrictedReason },
  };
  if (changes.length) {
    merged.audit = [...existing.audit, { at: new Date().toISOString(), actor: ctx.run.agentId, action: "amended", detail: changes.join("; ") }];
    await addFinding(ctx, {
      kind: "amendment",
      title: `Change detected: ${incoming.title}`,
      detail: changes.join("; "),
      opportunityId: incoming.id,
      sources: [{ label: incoming.source, url: incoming.sourceUrl }],
    });
  }
  await db.upsert("opportunities", merged);
  return changes.length ? "updated" : "unchanged";
}

type SamQuery = { naics?: string; title?: string };
const qLabel = (q: SamQuery) => (q.title ? `"${q.title}"` : `NAICS ${q.naics ?? "any"}`);

async function samScan(ctx: AgentContext, queries: SamQuery[], daysBack: number, keep: (o: Opportunity) => boolean, limit = 200) {
  const to = new Date();
  const from = new Date(Date.now() - daysBack * 86_400_000);
  const stats = { fetched: 0, new: 0, updated: 0, kept: 0 };
  const found: { id: string; title: string; buyer: string; deadline?: string; status: string; query: string }[] = [];
  for (const q of queries) {
    const { total, notices } = await searchSam({ postedFrom: from, postedTo: to, naics: q.naics, title: q.title, ptype: "o,k,p,r", limit });
    ctx.log("info", `SAM.gov ${qLabel(q)}: ${notices.length} of ${total} notices`);
    stats.fetched += notices.length;
    for (const n of notices) {
      const opp = normalizeSamNotice(n, ctx.run.agentId);
      if (!keep(opp)) continue;
      stats.kept++;
      if (!found.some((f) => f.id === opp.id)) found.push({ id: opp.id, title: opp.title, buyer: opp.buyer, deadline: opp.deadline, status: opp.status, query: qLabel(q) });
      const r = await mergeImported(ctx, opp);
      if (r === "new") {
        stats.new++;
        if (opp.verificationClass === "verified_open")
          await addFinding(ctx, { kind: "opportunity", title: opp.title, detail: `${opp.buyer} · deadline ${opp.deadline ?? "n/a"}${opp.setAside ? ` · set-aside ${opp.setAside}` : ""}`, opportunityId: opp.id, sources: [{ label: "SAM.gov", url: opp.sourceUrl }] });
      } else if (r === "updated") stats.updated++;
    }
  }
  return { ...stats, found };
}

/** Import notices from the shared SAM.gov feed (no extra SAM.gov requests) that pass `keep`. */
async function importFromFeed(ctx: AgentContext, keep: (n: SamNotice, o: Opportunity) => boolean) {
  const feed = await getSamFeed();
  if (feed.error && !feed.notices.length) throw new Error(`SAM.gov feed unavailable: ${feed.error}`);
  if (feed.error) ctx.log("warn", `SAM.gov refresh failed (${feed.error}); using the copy from ${feed.fetchedAt}.`);
  ctx.log("info", `Shared SAM.gov feed: ${feed.notices.length} notices fetched ${feed.fetchedAt ?? "never"}.`);
  const stats = { fetched: feed.notices.length, new: 0, updated: 0, kept: 0 };
  for (const n of feed.notices) {
    const opp = normalizeSamNotice(n, ctx.run.agentId);
    if (!keep(n, opp)) continue;
    stats.kept++;
    const r = await mergeImported(ctx, opp);
    if (r === "new") {
      stats.new++;
      if (opp.verificationClass === "verified_open")
        await addFinding(ctx, { kind: "opportunity", title: opp.title, detail: `${opp.buyer} · deadline ${opp.deadline ?? "n/a"}${opp.setAside ? ` · set-aside ${opp.setAside}` : ""}`, opportunityId: opp.id, sources: [{ label: "SAM.gov", url: opp.sourceUrl }] });
    } else if (r === "updated") stats.updated++;
  }
  return stats;
}

const federalScan: Handler = async (input, ctx) => {
  const { profile } = await profileSummary();
  const naics = (input.naics as string[] | undefined) ?? profile.naicsCodes;
  if (!naics.length && !profile.capabilities.length) throw new Error("Add NAICS codes or capabilities to your profile so the scout knows what to import. Everything posted is still visible in the Live Feed.");
  const exclude = profile.preferences.excludeKeywords.map((k) => k.toLowerCase());
  const stats = await importFromFeed(ctx, (n, o) => o.status !== "closed" && !isDefense(n.fullParentPathName ?? "") && profileMatch(n, naics, profile.capabilities).length > 0 && !exclude.some((k) => o.title.toLowerCase().includes(k)));
  ctx.log("info", `Imported ${stats.kept} notices matching your NAICS codes or capabilities (${stats.new} new).`);
  return { output: stats };
};

/**
 * Keyword search: SAM.gov matches each phrase against notice titles over the chosen period (max 1 year).
 * One SAM.gov request per phrase (basic API keys have a small daily quota), so phrases are capped at 4.
 * Closed and expired notices are skipped.
 */
const federalKeywordSearch: Handler = async (input, ctx) => {
  const { profile } = await profileSummary();
  const raw = (input.keywords as string[] | undefined)?.length ? (input.keywords as string[]) : profile.capabilities;
  const keywords = [...new Set(raw.map((k) => k.trim()).filter((k) => k.length >= 3))].slice(0, 4);
  if (!keywords.length) throw new Error("Give at least one search phrase (3+ letters), or add capabilities to your profile.");
  const daysBack = Math.min(364, Math.max(1, Number(input.daysBack ?? 90)));
  const exclude = profile.preferences.excludeKeywords.map((k) => k.toLowerCase());
  const out = await samScan(ctx, keywords.map((title) => ({ title })), daysBack, (o) => o.status !== "closed" && !exclude.some((k) => o.title.toLowerCase().includes(k)), 500);
  ctx.log("info", `Kept ${out.kept} open or undated notices for ${keywords.join(", ")} over the last ${daysBack} days.`);
  return { output: { ...out, keywords, daysBack, found: out.found.slice(0, 100) } };
};

// Commercial, non-sensitive categories prioritised for defense buyers.
const DEFENSE_COMMERCIAL_NAICS = ["315250", "323111", "561210", "541519", "541512", "493110", "484110", "611430", "236220", "424120", "322220", "561720"];
const defenseScan: Handler = async (_input, ctx) => {
  const { profile } = await profileSummary();
  const naics = [...new Set([...profile.naicsCodes, ...DEFENSE_COMMERCIAL_NAICS])];
  const exclude = profile.preferences.excludeKeywords.map((k) => k.toLowerCase());
  const stats = await importFromFeed(ctx, (n, o) => o.status !== "closed" && isDefense(n.fullParentPathName ?? "") && profileMatch(n, naics, profile.capabilities).length > 0 && !exclude.some((k) => o.title.toLowerCase().includes(k)));
  ctx.log("info", `Imported ${stats.kept} defense notices in commercial categories or matching your profile (${stats.new} new).`);
  return { output: stats };
};

// ------------------------------------------------------------- web-research scouts
export const scoutHandlers = {
  "federal-scout": { scan: federalScan, search: federalKeywordSearch },
  "defense-scout": { scan: defenseScan },
};
