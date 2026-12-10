"use client";
import { memo } from "react";
import { Globe, GlobeLock, Phone, PhoneOff, Star, MapPin, CircleSlash, Clock, UserRound, Mail, type LucideIcon } from "lucide-react";
import type { Row } from "@/lib/store/selectors";
import { getCategory } from "@/lib/categories";
import { formatDistance } from "@/lib/geo";
import { TIERS } from "@/lib/scoring";
import { Badge } from "../ui/badge";
import { cn } from "@/lib/utils";
import { PlacePhoto } from "./place-photo";

export const BusinessCard = memo(function BusinessCard({
  b,
  selected,
  hovered,
  saved,
  favorite,
  showPhotos,
  onSelect,
  onHover,
}: {
  b: Row;
  selected: boolean;
  hovered: boolean;
  saved: boolean;
  favorite: boolean;
  showPhotos: boolean;
  onSelect: () => void;
  onHover: (on: boolean) => void;
}) {
  const cat = getCategory(b.categoryId ?? "");
  const tier = TIERS[b.score.tier];
  return (
    <article
      id={`card-${b.id}`}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect())}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className={cn(
        "group relative flex cursor-pointer gap-2.5 rounded-xl border bg-panel p-2.5 outline-none transition [content-visibility:auto] [contain-intrinsic-size:auto_110px]",
        selected ? "border-radar/70 shadow-[0_0_0_1px_rgb(34_197_94/0.35),0_8px_24px_-12px_rgb(34_197_94/0.5)]" : hovered ? "border-blue/50" : "border-line hover:border-line/80 hover:bg-panel-2",
        "focus-visible:ring-2 focus-visible:ring-ring/60",
      )}
      data-testid="business-card"
      data-id={b.id}
      data-selected={selected}
    >
      <span className="absolute inset-y-2 left-0 w-0.5 rounded-full" style={{ background: cat?.color ?? "#94a3b8" }} />
      <PlacePhoto b={b} enabled={showPhotos} className="size-14 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1.5">
          <h4 className="min-w-0 flex-1 truncate text-[13.5px] font-semibold leading-5">{b.name}</h4>
          {favorite && <Star className="mt-0.5 size-3.5 shrink-0 fill-amber text-amber" aria-label="Favorite" />}
          <span className="tabular shrink-0 rounded-md px-1.5 text-[11.5px] font-semibold leading-5" style={{ color: tier.color, background: `${tier.color}1f` }} title={`${tier.label} · opportunity score`}>
            {b.score.score}
          </span>
        </div>
        <div className="flex items-center gap-1.5 truncate text-[11.5px] text-muted">
          <span className="truncate">{b.primaryTypeLabel ?? cat?.label}</span>
          <span>·</span>
          <MapPin className="size-3 shrink-0" />
          <span className="tabular">{formatDistance(b.distanceM)}</span>
          {b.rating != null && (
            <>
              <span>·</span>
              <Star className="size-3 shrink-0 fill-amber text-amber" />
              <span className="tabular text-fg">{b.rating.toFixed(1)}</span>
              <span className="tabular">({b.userRatingCount ?? 0})</span>
            </>
          )}
        </div>
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] leading-[18px]" data-testid="card-contact">
          <ContactBit
            icon={b.phoneState === "not_listed" ? PhoneOff : Phone}
            value={b.phone}
            missing={b.phoneState === "not_requested" ? "Phone not retrieved" : "No phone listed"}
            label="Phone"
            testid="card-phone"
            mono
          />
          <ContactBit icon={UserRound} value={b.ownerName} missing="Owner not listed" label="Owner" testid="card-owner" you={b.contactSource === "you"} />
          <ContactBit icon={Mail} value={b.email} missing="No email listed" label="Email" testid="card-email" you={b.contactSource === "you"} />
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {b.source === "demo" && <Badge variant="demo">DEMO</Badge>}
          {b.websiteState === "listed" ? (
            <Badge variant="blue">
              <Globe /> Website
            </Badge>
          ) : b.websiteState === "not_listed" ? (
            <Badge variant="amber" title="Google lists no website. This does not confirm the business has none.">
              <GlobeLock /> No website listed
            </Badge>
          ) : null}
          {b.status !== "OPERATIONAL" && b.status !== "UNKNOWN" && (
            <Badge variant="red">
              <CircleSlash /> {b.status === "CLOSED_PERMANENTLY" ? "Closed permanently" : "Temporarily closed"}
            </Badge>
          )}
          {b.openNow != null && b.status === "OPERATIONAL" && (
            <Badge variant={b.openNow ? "green" : "default"}>
              <Clock /> {b.openNow ? "Open now" : "Closed now"}
            </Badge>
          )}
          {saved && <Badge variant="purple">Saved</Badge>}
        </div>
      </div>
    </article>
  );
});

/** One contact value on a card. Missing values stay visible but quiet, so the row
 * keeps the same shape from card to card. */
function ContactBit({ icon: Icon, value, missing, label, testid, mono, you }: { icon: LucideIcon; value?: string; missing: string; label: string; testid: string; mono?: boolean; you?: boolean }) {
  return (
    <span
      className={cn("flex min-w-0 max-w-full items-center gap-1", value ? "text-fg/90" : "text-muted/70")}
      title={value ? `${label}: ${value}${you ? " (added by you)" : ""}` : missing}
      data-testid={testid}
      data-missing={!value || undefined}
    >
      <Icon className={cn("size-3 shrink-0", value ? "text-muted" : "opacity-60")} aria-hidden />
      <span className="sr-only">{label}: </span>
      <span className={cn("truncate", mono && value && "tabular", !value && "italic")}>{value ?? missing}</span>
      {you && value && <span className="shrink-0 rounded bg-purple/15 px-1 text-[9.5px] font-semibold uppercase tracking-wide text-purple">you</span>}
    </span>
  );
}
