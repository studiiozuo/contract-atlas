"use client";
// Live updates: polls /api/live every 15s while the tab is visible and refreshes server components
// when the activity version changes. If Supabase Realtime is configured (public URL + anon key),
// a broadcast ping triggers the refresh immediately.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function LiveRefresh({ compact }: { compact?: boolean }) {
  const router = useRouter();
  const version = useRef<string | null>(null);
  const [live, setLive] = useState<"live" | "offline">("live");
  useEffect(() => {
    let stop = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/live", { cache: "no-store" });
        if (!r.ok) throw new Error();
        const { version: v } = (await r.json()) as { version: string };
        if (version.current !== null && v !== version.current) router.refresh();
        version.current = v;
        setLive("live");
      } catch {
        setLive("offline");
      }
    };
    void check();
    const t = setInterval(check, 15_000);
    document.addEventListener("visibilitychange", check);
    let cleanup: (() => void) | undefined;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (url && key) {
      import("@supabase/supabase-js").then(({ createClient }) => {
        if (stop) return;
        const sb = createClient(url, key, { auth: { persistSession: false } });
        const ch = sb.channel("studio-live").on("broadcast", { event: "change" }, () => router.refresh()).subscribe();
        cleanup = () => void sb.removeChannel(ch);
      });
    }
    return () => {
      stop = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", check);
      cleanup?.();
    };
  }, [router]);
  return (
    <span className="flex items-center gap-1.5 text-[11.5px] text-muted" title="Dashboard refreshes automatically when agents record new activity">
      <span className={`h-2 w-2 rounded-full ${live === "live" ? "bg-emerald-500" : "bg-slate-300"}`} />
      {!compact && (live === "live" ? "Live" : "Offline")}
    </span>
  );
}
