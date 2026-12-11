"use client";
// Realtime snapshot from /api/workforce/stream (Server-Sent Events). Falls back to polling if SSE is unavailable.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { AgentEvent, AgentPromotion, AgentState, HeadquartersUpgrade, Notification } from "@/lib/pw/types";

export interface LiveSnapshot {
  env: "demo" | "live";
  globalPause: boolean;
  mode: string;
  agents: { id: string; state: AgentState; simulated: boolean; task: string | null; level: number; xp: number }[];
  pendingApprovals: number;
  unread: number;
  notifications: Notification[];
  events: AgentEvent[];
  celebrations: { promotions: AgentPromotion[]; upgrades: HeadquartersUpgrade[] };
  queue: { queued: number; leased: number };
}

const Ctx = createContext<{ snap: LiveSnapshot | null; connected: boolean }>({ snap: null, connected: false });
export const useLive = () => useContext(Ctx);

export function LiveProvider({ children }: { children: ReactNode }) {
  const [snap, setSnap] = useState<LiveSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    let es: EventSource | null = null;
    const startPolling = () => {
      if (poll.current) return;
      const tick = () => fetch("/api/workforce/stream?once=1").then((r) => r.json()).then(setSnap).catch(() => {});
      tick();
      poll.current = setInterval(tick, 5000);
    };
    try {
      es = new EventSource("/api/workforce/stream");
      es.onmessage = (m) => {
        setConnected(true);
        try { setSnap(JSON.parse(m.data)); } catch { /* ignore */ }
      };
      es.onerror = () => {
        setConnected(false);
        if (es?.readyState === EventSource.CLOSED) startPolling();
      };
    } catch {
      startPolling();
    }
    return () => {
      es?.close();
      if (poll.current) clearInterval(poll.current);
    };
  }, []);
  return <Ctx.Provider value={{ snap, connected }}>{children}</Ctx.Provider>;
}
