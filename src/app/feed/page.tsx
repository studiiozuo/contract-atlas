import { after } from "next/server";
import { db } from "@/lib/db";
import { fillBenchmarks, readBenchmarks, type Benchmark } from "@/lib/sources/benchmarks";
import { money } from "@/lib/format";
import type { AwardRecord, Opportunity } from "@/lib/types";
import { getActiveProfile } from "@/lib/services";
import { explainSamError, getSamFeed, profileMatch } from "@/lib/sources/feed";
import { isDefense, normalizeSamNotice } from "@/lib/sources/sam";
import { searchAwards } from "@/lib/sources/usaspending";
import { PageHeader } from "@/components/ui";
import { FeedClient } from "@/components/feed-client";
import { facetCounts, groupOf, kindOf, parseQuery, passes, sectorOf, sizeOf, sortItems, type FeedItem } from "@/lib/feed-view";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface AwardsCache { id: "awards-feed"; fetchedAt: string; key: string; awards: AwardRecord[]; error?: string }

/** Recent contract awards from USAspending (history, not open bids). Cached 12h; no key or quota needed. */
async function recentAwards(keywords: string[], naics: string[]): Promise<AwardsCache> {
  const key = JSON.stringify([keywords, naics, "dod"]);
  const cur = await db.get<AwardsCache>("settings", "awards-feed");
  if (cur && cur.key === key && Date.now() - new Date(cur.fetchedAt).getTime() < 12 * 3_600_000) return cur;
  const end = new Date();
  const start = new Date(Date.now() - 90 * 86_400_000);
  try {
    const awards = await searchAwards({ startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10), keywords: keywords.length ? keywords : undefined, naics: !keywords.length && naics.length ? naics : undefined, agencyName: "Department of Defense" }, 40, "Start Date");
    const next: AwardsCache = { id: "awards-feed", fetchedAt: new Date().toISOString(), key, awards };
    await db.upsert("settings", next);
    return next;
  } catch (e) {
    return { id: "awards-feed", fetchedAt: cur?.fetchedAt ?? new Date(0).toISOString(), key, awards: cur?.awards ?? [], error: e instanceof Error ? e.message : String(e) };
  }
}

const PAGE = 50;

function typical(bench: Record<string, Benchmark>, naics?: string): FeedItem["value"] {
  const b = naics ? bench[naics] : undefined;
  if (!b) return undefined;
  return { amount: b.median, low: b.p25, high: b.p75, basis: "typical", note: `Typical Department of Defense award in NAICS ${naics}: median of ${b.n} DoD awards in the last 12 months (USAspending), middle half ${money(b.p25, true)}–${money(b.p75, true)}. Not the value of this notice.` };
}

export default async function Feed({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = parseQuery(await searchParams);
  const profile = await getActiveProfile();
  const [feed, opps, bench] = await Promise.all([getSamFeed(), db.list<Opportunity>("opportunities"), readBenchmarks()]);
  const tracked = new Set(opps.map((o) => o.id));
  const caps = profile.capabilities.filter((c) => c.trim().length >= 3).slice(0, 5);
  const awards = await recentAwards(caps, profile.naicsCodes.slice(0, 5));

  // Only notices the public can bid on now: solicitations / combined synopses that are active with a future (or no) deadline.
  const all: FeedItem[] = feed.notices.flatMap((n): FeedItem[] => {
    const o = normalizeSamNotice(n, "live-feed");
    const path = (n.fullParentPathName ?? "").split(".").map((s) => s.trim()).filter(Boolean);
    const size = sizeOf(n);
    const defense = isDefense(n.fullParentPathName ?? "");
    const stated = Number(n.award?.amount);
    if (o.status !== "open" || groupOf(n) !== "Solicitation") return [];
    return [{
      id: n.noticeId,
      oppId: o.id,
      title: n.title,
      // For DoD, the component (Army, Navy, Air Force, DLA…) is the useful buyer name.
      agency: (defense && path[1] ? path[1] : path[0]) ?? "Unknown agency",
      office: path.length > 1 ? path[path.length - 1] : undefined,
      group: groupOf(n),
      setAside: n.typeOfSetAsideDescription ?? n.typeOfSetAside ?? undefined,
      naics: n.naicsCode,
      sector: sectorOf(n.naicsCode),
      psc: n.classificationCode,
      kind: kindOf(n.classificationCode),
      size: size.size,
      sizeWhy: size.why,
      source: defense ? "defense" : "federal",
      value: stated > 0 ? { amount: stated, basis: "stated", note: "Amount stated on the SAM.gov notice" } : typical(bench, n.naicsCode),
      solNumber: n.solicitationNumber,
      posted: n.postedDate,
      deadline: o.deadline,
      open: o.status === "open",
      defense,
      restricted: Boolean(o.signals.restricted),
      place: [n.placeOfPerformance?.city?.name, n.placeOfPerformance?.state?.code].filter(Boolean).join(", ") || undefined,
      url: n.uiLink ?? `https://sam.gov/opp/${n.noticeId}/view`,
      match: profileMatch(n, profile.naicsCodes, profile.capabilities),
      tracked: tracked.has(o.id),
    }];
  });
  // Look up typical award sizes for categories not benchmarked yet, after the page is sent.
  const counts = new Map<string, number>();
  for (const i of all) if (i.naics && !bench[i.naics]) counts.set(i.naics, (counts.get(i.naics) ?? 0) + 1);
  const missing = [...profile.naicsCodes, ...[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)];
  if (counts.size) after(() => fillBenchmarks(missing, 45_000).catch(() => 0));

  const now = Date.now();
  const list = sortItems(all.filter((i) => passes(i, f, now)), f.sort);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const page = Math.min(f.page, pages);

  return (
    <div>
      <PageHeader title="Live Feed" sub="Department of Defense solicitations open to public bidding, from SAM.gov (posted in the last 7 days). Values are stated where the notice gives one, otherwise the typical past DoD award in the same category. Track a notice to score it and add it to your pipeline." />
      <FeedClient
        items={list.slice((page - 1) * PAGE, page * PAGE)}
        shown={list.length}
        totalStored={all.length}
        matches={all.filter((i) => i.match.length).length}
        page={page}
        pages={pages}
        facets={facetCounts(all, f, now)}
        query={f}
        fetchedAt={feed.fetchedAt}
        days={feed.days ?? []}
        partial={feed.lastTotal && feed.lastFetched && feed.lastTotal > feed.lastFetched ? { fetched: feed.lastFetched, total: feed.lastTotal } : undefined}
        error={feed.error ? { message: feed.error, explain: explainSamError(feed.error), at: feed.errorAt } : undefined}
        hasProfile={profile.naicsCodes.length > 0 || profile.capabilities.length > 0}
        awards={awards.awards}
        awardsError={awards.error}
        awardsBasis={caps.length ? `matching “${caps.join("”, “")}”` : profile.naicsCodes.length ? `in NAICS ${profile.naicsCodes.slice(0, 5).join(", ")}` : "across all DoD contracts"}
      />
    </div>
  );
}
