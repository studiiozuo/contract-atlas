"use client";
import { useState } from "react";
import { Building2 } from "lucide-react";
import type { Business } from "@/lib/types";
import { getCategory } from "@/lib/categories";
import { cn } from "@/lib/utils";

/** Google photos are fetched on demand through /api/places/photo (key stays server-side).
 * Demo records and disabled photo loading show a category placeholder instead. */
export function PlacePhoto({ b, enabled, className, name, width = 160 }: { b: Business; enabled: boolean; className?: string; name?: string; width?: number }) {
  const [failed, setFailed] = useState(false);
  const color = getCategory(b.categoryId ?? "")?.color ?? "#64748b";
  const photo = name ?? b.photoNames?.[0];
  if (enabled && b.source === "google" && photo && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- short-lived Google URL via redirect; next/image would cache it
      <img src={`/api/places/photo?name=${encodeURIComponent(photo)}&w=${width}`} alt={`Photo of ${b.name}`} loading="lazy" onError={() => setFailed(true)} className={cn("object-cover", className)} />
    );
  }
  return (
    <div className={cn("grid place-items-center overflow-hidden", className)} style={{ background: `linear-gradient(135deg, ${color}33, ${color}0d)` }} aria-hidden>
      <span className="text-[15px] font-semibold" style={{ color }}>
        {b.name
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0])
          .join("")
          .toUpperCase() || <Building2 />}
      </span>
    </div>
  );
}
