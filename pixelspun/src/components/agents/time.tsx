"use client";
import { ago } from "@/lib/format";
// Relative/locale times differ between server render and hydration; suppress that expected text mismatch.
export const Ago = ({ iso }: { iso: string | null | undefined }) => <span suppressHydrationWarning title={iso ?? undefined}>{ago(iso)}</span>;
export const When = ({ iso, date }: { iso: string | null | undefined; date?: boolean }) => <span suppressHydrationWarning>{iso ? (date ? new Date(iso).toLocaleDateString() : new Date(iso).toLocaleString()) : "—"}</span>;
