"use client";
import { ago } from "@/lib/format";

/** Relative time that tolerates server/client clock drift during hydration. */
export function Ago({ iso }: { iso: string | null | undefined }) {
  return <span suppressHydrationWarning>{ago(iso)}</span>;
}
