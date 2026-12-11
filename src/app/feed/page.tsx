import { realSetAside } from "@/lib/bid-guide";
import { after } from "next/server";
import { db } from "@/lib/db";
import { fillBenchmarks, readBenchmarks, type Benchmark } from "@/lib/sources/benchmarks";
import { money } from "@/lib/format";
import type { AwardRecord, Opportunity } from "@/lib/types";
import { getActiveProfile } from "@/lib/services";
import { explainSamError, getSamFeed, profileMatch } from "@/lib/sources/feed";
import { readNoticeValues } from "@/lib/sources/notice-values";
import { isDefense, normalizeSamNotice } from "@/lib/sources/sam";
import { searchAwards } from "@/lib/sources/usaspending";
import { PageHeader } from "@/components/ui";
import { FeedClient } from "@/components/feed-client";
import { contactsOf, everydaySupply, statedValueIn, prettyAgency, facetCounts, groupOf, kindOf, parseQuery, passes, sectorOf, sizeOf, sortItems, type FeedItem } from "@/lib/feed-view";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface AwardsCache { id: "awards-feed"; fetchedAt: string; key: string; awards: AwardRecord[]; error?: string }

/** Recent contract awards from USAspending (history, not open bids). Cached 12h; no key or quota needed. */
async function recentAwards(keywords: string[], naics: string[]): Promise<AwardsCache> {
  const key = JSON.stringify([keywords, naics, "federal"]);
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

/** The feed lists at most this many contracts at once (after filters and sorting); filters narrow the rest. */
const MAX_LISTED = 1000;

function typical(bench: Record<string, Benchmark>, naics: string | undefined, dod: boolean): FeedItem["value"] {
  const b = naics ? bench[naics] : undefined;
  if (!b) return undefined;
  const who = dod ? "Department of Defense" : "federal";
  return { amount: b.median, low: b.p25, high: b.p75, basis: "typical", note: `Typical ${who} award in NAICS ${naics}: median of ${b.n} ${dod ? "DoD" : "federal"} awards in the last 12 months (USAspending), middle half ${money(b.p25, true)}–${money(b.p75, true)}. Not the value of this notice.` };
}

export default async function Feed({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = parseQuery(await searchParams);
  const profile = await getActiveProfile();
  const [feed, opps, benchDod, benchAll, noticeValues] = await Promise.all([getSamFeed(), db.list<Opportunity>("opportunities"), readBenchmarks("dod"), readBenchmarks("all"), readNoticeValues()]);
  const tracked = new Set(opps.map((o) => o.id));
  const caps = profile.capabilities.filter((c) => c.trim().length >= 3).slice(0, 5);
  const awards = await recentAwards(caps, profile.naicsCodes.slice(0, 5));

  // Only notices the public can bid on now: solicitations / combined synopses that are active with a future (or no) deadline.
  // Everyday supplies only: ordinary goods, nothing sensitive (see everydaySupply).
  const all: FeedItem[] = feed.notices.flatMap((n): FeedItem[] => {
    const o = normalizeSamNotice(n, "live-feed");
    const path = (n.fullParentPathName ?? "").split(".").map((s) => s.trim()).filter(Boolean);
    const size = sizeOf(n);
    const defense = isDefense(n.fullParentPathName ?? "");
    const stated = Number(n.award?.amount);
    const looked = noticeValues[n.noticeId];
    const inTitle = statedValueIn(n.title ?? "", true);
    if (o.status !== "open" || groupOf(n) !== "Solicitation") return [];
    if (!everydaySupply({ psc: n.classificationCode, title: n.title, restricted: Boolean(o.signals.restricted) })) return [];
    return [{
      id: n.noticeId,
      oppId: o.id,
      title: n.title,
      // For DoD, the component (Army, Navy, Air Force, DLA…) is the useful buyer name.
      agency: prettyAgency((defense && path[1] ? path[1] : path[0]) ?? "Unknown agency"),
      dept: path[0] ? prettyAgency(path[0]) : "Unknown agency",
      sub: path[1] && path[1] !== path[0] ? prettyAgency(path[1]) : undefined,
      office: path.length > 1 ? prettyAgency(path[path.length - 1]) : undefined,
      group: groupOf(n),
      setAside: realSetAside(n.typeOfSetAsideDescription ?? n.typeOfSetAside),
      naics: n.naicsCode,
      sector: sectorOf(n.naicsCode),
      psc: n.classificationCode,
      kind: kindOf(n.classificationCode),
      size: size.size,
      sizeWhy: size.why,
      source: defense ? "defense" : "federal",
      // Only values the notice states are shown as its value; the typical past award is a separate, labelled hint.
      value:
        stated > 0 ? { amount: stated, basis: "stated", note: "Amount stated on the SAM.gov notice" }
        : looked && !("none" in looked) ? { amount: looked.amount, low: looked.low, high: looked.high, basis: "stated", note: `From the notice text: ${looked.quote}` }
        : inTitle ? { amount: inTitle.amount, low: inTitle.low, high: inTitle.high, basis: "stated", note: `From the notice title: ${inTitle.quote}` }
        : typical(defense ? benchDod : benchAll, n.naicsCode, defense),
      valueChecked: Boolean(looked),
      contacts: contactsOf(n.pointOfContact),
      descUrl: n.description?.startsWith("https://api.sam.gov/") ? n.description : undefined,
      solNumber: n.solicitationNumber,
      posted: n.postedDate,
      deadline: o.deadline,
      open: o.status === "open",
      defense,
      restricted: Boolean(o.signals.restricted),
      place: [n.placeOfPerformance?.city?.name, n.placeOfPerformance?.state?.code].filter(Boolean).join(", ") || undefined,
      // Public notice page. SAM.gov's uiLink points into the signed-in workspace, which visitors without an account cannot open.
      url: `https://sam.gov/opp/${n.noticeId}/view`,
      match: profileMatch(n, profile.naicsCodes, profile.capabilities),
      tracked: tracked.has(o.id),
    }];
  });
  // Look up typical award sizes for categories not benchmarked yet, after the page is sent.
  const missingFor = (dod: boolean) => {
    const bench = dod ? benchDod : benchAll;
    const counts = new Map<string, number>();
    for (const i of all) if (i.defense === dod && i.naics && !bench[i.naics]) counts.set(i.naics, (counts.get(i.naics) ?? 0) + 1);
    return counts.size ? [...profile.naicsCodes, ...[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)] : [];
  };
  const missDod = missingFor(true);
  const missAll = missingFor(false);
  if (missDod.length || missAll.length)
    after(async () => {
      await fillBenchmarks(missDod, 22_000, "dod").catch(() => 0);
      await fillBenchmarks(missAll, 22_000, "all").catch(() => 0);
    });

  const now = Date.now();
  const list = sortItems(all.filter((i) => passes(i, f, now)), f.sort);
  const listed = list.slice(0, MAX_LISTED);
  const pages = Math.max(1, Math.ceil(listed.length / f.per));
  const page = Math.min(f.page, pages);

  return (
    <div>
      <PageHeader title="Live Feed" sub="Everyday supplies the federal government is buying now (cleaning and paper goods, cups and kitchen supplies, office supplies, packaging, furniture, clothing, food, fuel…), open for public bidding on SAM.gov. Weapons, aircraft and ship parts, and anything that looks controlled or classified are left out. Clearance requirements are in each solicitation’s documents, so confirm on SAM.gov before bidding." />
      <FeedClient
        items={listed.slice((page - 1) * f.per, page * f.per)}
        listed={listed.length}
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
        awardsBasis={caps.length ? `matching “${caps.join("”, “")}”` : profile.naicsCodes.length ? `in NAICS ${profile.naicsCodes.slice(0, 5).join(", ")}` : "across all federal contracts"}
      />
    </div>
  );
}
