"use client";
import { AnimatePresence, motion } from "motion/react";
import { ChevronUp, Globe, Mail, Phone, Star, UserRound, X } from "lucide-react";
import { set, setUI, useStore } from "@/lib/store/store";
import { useScoredRows } from "@/lib/store/selectors";
import { getCategory } from "@/lib/categories";
import { formatDistance } from "@/lib/geo";
import { TIERS } from "@/lib/scoring";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";

/** Expandable preview anchored to the bottom of the map for the selected pin. */
export function SelectedPreview() {
  const id = useStore((s) => s.selectedId);
  const detailOpen = useStore((s) => s.detailOpen);
  const rows = useScoredRows();
  const b = id ? rows.find((r) => r.id === id) : undefined;
  return (
    <AnimatePresence>
      {b && !detailOpen && (
        <motion.div
          key={b.id}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          className="glass absolute bottom-3 left-1/2 z-20 w-[min(380px,calc(100%-1.5rem))] -translate-x-1/2 rounded-xl border border-line p-3 shadow-2xl lg:left-auto lg:right-14 lg:translate-x-0"
          data-testid="selected-preview"
        >
          <div className="flex items-start gap-2">
            <span className="mt-1 size-2.5 shrink-0 rounded-full" style={{ background: getCategory(b.categoryId ?? "")?.color ?? "#94a3b8" }} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate text-[14px] font-semibold">{b.name}</h3>
                {b.source === "demo" && <Badge variant="demo">DEMO</Badge>}
              </div>
              <p className="truncate text-[12px] text-muted">
                {b.primaryTypeLabel} · {formatDistance(b.distanceM)}
                {b.rating != null && (
                  <>
                    {" "}
                    · <Star className="inline size-3 fill-amber text-amber" /> {b.rating} ({b.userRatingCount})
                  </>
                )}
              </p>
            </div>
            <span className="tabular rounded-md px-1.5 py-0.5 text-[12px] font-semibold" style={{ color: TIERS[b.score.tier].color, background: `${TIERS[b.score.tier].color}1a` }}>
              {b.score.score}
            </span>
            <Button size="icon-sm" variant="ghost" onClick={() => set({ selectedId: null })} aria-label="Close preview">
              <X />
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            <Badge variant={b.websiteState === "listed" ? "blue" : b.websiteState === "not_listed" ? "amber" : "default"}>
              <Globe /> {b.websiteState === "listed" ? "Website listed" : b.websiteState === "not_listed" ? "No website listed" : "Website not retrieved"}
            </Badge>
            <Badge variant={b.phoneState === "listed" ? "green" : "default"}>
              <Phone /> {b.phoneState === "listed" ? b.phone : b.phoneState === "not_listed" ? "No phone listed" : "Phone not retrieved"}
            </Badge>
            <Badge variant={b.ownerName ? "purple" : "default"} className="max-w-full" data-testid="preview-owner">
              <UserRound /> <span className="truncate">{b.ownerName ?? "Owner not listed"}</span>
            </Badge>
            <Badge variant={b.email ? "purple" : "default"} className="max-w-full" data-testid="preview-email">
              <Mail /> <span className="truncate">{b.email ?? "No email listed"}</span>
            </Badge>
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="mt-2.5 w-full"
            onClick={() => {
              set({ detailOpen: true });
              setUI({ rightOpen: true, mobileTab: "results" });
            }}
            data-testid="open-intel"
          >
            <ChevronUp /> Open intelligence panel
          </Button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
