"use client";
import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useStore } from "./store";
import type { Business, Contact, Filters, SortKey } from "../types";
import { scoreBusiness, type Score } from "../scoring";
import { metersToMiles } from "../geo";

export type Row = Business & { score: Score };

export function filterRows(rows: Row[], f: Filters, sort: SortKey, query = ""): Row[] {
  const q = query.trim().toLowerCase();
  const out = rows.filter((b) => {
    if (b.categoryId && f.hiddenCategories.includes(b.categoryId)) return false;
    if (f.subcategories.length && !f.subcategories.some((t) => b.types.includes(t) || b.primaryType === t)) return false;
    if (f.minRating > 0 && (b.rating ?? 0) < f.minRating) return false;
    if (f.minReviews > 0 && (b.userRatingCount ?? 0) < f.minReviews) return false;
    if (f.website !== "any" && b.websiteState !== f.website) return false;
    if (f.phone !== "any" && b.phoneState !== f.phone) return false;
    if (f.status === "operational" && b.status !== "OPERATIONAL") return false;
    if (f.status === "closed" && b.status === "OPERATIONAL") return false;
    if (f.openNow && b.openNow !== true) return false;
    if (f.maxDistanceMiles != null && b.distanceM != null && metersToMiles(b.distanceM) > f.maxDistanceMiles) return false;
    if (f.minPriority > 0 && b.score.score < f.minPriority) return false;
    if (q && !`${b.name} ${b.primaryTypeLabel ?? ""} ${b.address ?? ""} ${b.ownerName ?? ""} ${b.email ?? ""}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const cmp: Record<SortKey, (a: Row, b: Row) => number> = {
    distance: (a, b) => (a.distanceM ?? 1e12) - (b.distanceM ?? 1e12),
    rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || (b.userRatingCount ?? 0) - (a.userRatingCount ?? 0),
    reviews: (a, b) => (b.userRatingCount ?? -1) - (a.userRatingCount ?? -1),
    name: (a, b) => a.name.localeCompare(b.name),
    priority: (a, b) => b.score.score - a.score.score,
  };
  return out.sort(cmp[sort]);
}

/** A contact the user entered replaces the record's own (demo) contact as a whole, so
 * the two sources are never mixed in one row. */
export function withContact(b: Business, c?: Contact): Business {
  if (!c) return b;
  return { ...b, ownerName: c.ownerName, email: c.email, contactSource: "you" };
}

/** All scored rows (unfiltered). Scores are computed at display time, never stored. */
export function useScoredRows(): Row[] {
  const { businesses, checks, refs, campaigns, activeCampaignId, assessments, pixelspun, contacts } = useStore(
    useShallow((s) => ({
      businesses: s.businesses,
      contacts: s.contacts,
      checks: s.checks,
      refs: s.refs,
      campaigns: s.campaigns,
      activeCampaignId: s.activeCampaignId,
      assessments: s.assessments,
      pixelspun: s.pixelspun,
    })),
  );
  return useMemo(() => {
    const campaign = pixelspun ? campaigns.find((c) => c.id === activeCampaignId) ?? null : null;
    return businesses.map((b) => ({
      ...withContact(b, contacts[b.id]),
      score: scoreBusiness(b, {
        check: b.website ? checks[b.website] : undefined,
        stage: refs[b.id]?.stage,
        campaign,
        manual: assessments[b.id],
      }),
    }));
  }, [businesses, checks, refs, campaigns, activeCampaignId, assessments, pixelspun, contacts]);
}

export function useVisibleRows(query = ""): Row[] {
  const rows = useScoredRows();
  const filters = useStore((s) => s.filters);
  const sort = useStore((s) => s.sort);
  return useMemo(() => filterRows(rows, filters, sort, query), [rows, filters, sort, query]);
}
