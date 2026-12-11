"use client";
import { useSyncExternalStore } from "react";
import { ago } from "@/lib/format";

const noop = () => () => {};

/** Relative time that is hydration-safe: SSR renders a stable UTC timestamp, the client switches to "5m ago". */
export function When({ iso, fallback = "never", prefix = "" }: { iso: string | null | undefined; fallback?: string; prefix?: string }) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  if (!iso) return <>{fallback}</>;
  return <time dateTime={iso} title={iso}>{prefix}{mounted ? ago(iso) : iso.slice(0, 16).replace("T", " ") + " UTC"}</time>;
}
/** Absolute timestamp, formatted identically on server and client (UTC). */
export const utc = (iso: string | null | undefined) => (iso ? iso.slice(0, 16).replace("T", " ") + " UTC" : "—");
