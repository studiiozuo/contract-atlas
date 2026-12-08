import { db } from "@/lib/db";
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
  const key = JSON.stringify([keywords, naics]);
  const cur = await db.get<AwardsCache>("settings", "awards-feed");
  if (cur && cur.key === key && Date.now() - new Date(cur.fetchedAt).getTime() < 12 * 3_600_000) return cur;
  const end = new Date();
  const start = new Date(Date.now() - 90 * 86_400_000);
  try {
    const awards = await searchAwards({ startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10), keywords: keywords.length ? keywords : undefined, naics: !keywords.length && naics.length ? naics : undefined }, 40, "Start Date");
    const next: AwardsCache = { id: "awards-feed", fetchedAt: new Date().toISOString(), key, awards };
    await db.upsert("settings", next);
    return next;
  } catch (e) {
    return { id: "awards-feed", fetchedAt: cur?.fetchedAt ?? new Date(0).toISOString(), key, awards: cur?.awards ?? [], error: e instanceof Error ? e.message : String(e) };
  }
}

const PAGE = 50;

export default async function Feed({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = parseQuery(await searchParams);
  const profile = await getActiveProfile();
  const [feed, opps] = await Promise.all([getSamFeed(), db.list<Opportunity>("opportunities")]);
  const tracked = new Set(opps.map((o) => o.id));
  const caps = profile.capabilities.filter((c) => c.trim().length >= 3).slice(0, 5);
  const awards = await recentAwards(caps, profile.naicsCodes.slice(0, 5));

  const all: FeedItem[] = feed.notices.map((n) => {
    const o = normalizeSamNotice(n, "live-feed");
    const path = (n.fullParentPathName ?? "").split(".").map((s) => s.trim()).filter(Boolean);
    const size = sizeOf(n);
    return {
      id: n.noticeId,
      oppId: o.id,
      title: n.title,
      agency: path[0] ?? "Unknown agency",
      office: path.length > 1 ? path[path.length - 1] : undefined,
      group: groupOf(n),
      setAside: n.typeOfSetAsideDescription ?? n.typeOfSetAside ?? undefined,
      naics: n.naicsCode,
      sector: sectorOf(n.naicsCode),
      psc: n.classificationCode,
      kind: kindOf(n.classificationCode),
      size: size.size,
      sizeWhy: size.why,
      solNumber: n.solicitationNumber,
      posted: n.postedDate,
      deadline: o.deadline,
      open: o.status === "open",
      defense: isDefense(n.fullParentPathName ?? ""),
      restricted: Boolean(o.signals.restricted),
      place: [n.placeOfPerformance?.city?.name, n.placeOfPerformance?.state?.code].filter(Boolean).join(", ") || undefined,
      url: n.uiLink ?? `https://sam.gov/opp/${n.noticeId}/view`,
      match: profileMatch(n, profile.naicsCodes, profile.capabilities),
      tracked: tracked.has(o.id),
    };
  });
  const now = Date.now();
  const list = sortItems(all.filter((i) => passes(i, f, now)), f.sort);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const page = Math.min(f.page, pages);

  return (
    <div>
      <PageHeader title="Live Feed" sub="Everything posted on SAM.gov in the last 7 days, refreshed a few times a day, plus recent contract awards. Filtering costs no SAM.gov requests. Track a notice to score it and add it to your pipeline." />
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
        awardsBasis={caps.length ? `matching “${caps.join("”, “")}”` : profile.naicsCodes.length ? `in NAICS ${profile.naicsCodes.slice(0, 5).join(", ")}` : "across all contracts"}
      />
    </div>
  );
}
