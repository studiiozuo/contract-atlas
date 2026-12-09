"use client";
import dynamic from "next/dynamic";

/** The dashboard reads localStorage, geolocation and the Maps SDK, so it renders on the client only. */
const AppShell = dynamic(() => import("./app-shell").then((m) => m.AppShell), {
  ssr: false,
  loading: () => (
    <div className="grid h-dvh place-items-center bg-bg text-muted">
      <div className="flex items-center gap-3 text-sm">
        <span className="relative inline-flex size-3">
          <span className="absolute inset-0 animate-ping rounded-full bg-radar/60" />
          <span className="relative size-3 rounded-full bg-radar" />
        </span>
        Initialising LOCALRADAR…
      </div>
    </div>
  ),
});

export function ClientApp() {
  return <AppShell />;
}
