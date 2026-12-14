"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

export type ActivityEvent = {
  id: number;
  ts: string;
  level: "info" | "warn" | "error" | string;
  agent: string | null;
  type: string;
  message: string;
  data: Record<string, unknown> | null;
};

type Toast = { id: number; kind: "ok" | "error" | "info"; text: string };

type Ctx = {
  connected: boolean;
  tick: number;
  events: ActivityEvent[];
  toasts: Toast[];
  toast: (kind: Toast["kind"], text: string) => void;
  dismiss: (id: number) => void;
};

const EventsCtx = createContext<Ctx>({
  connected: false, tick: 0, events: [], toasts: [], toast: () => {}, dismiss: () => {},
});

export function useEvents() {
  return useContext(EventsCtx);
}

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000").replace(/\/$/, "");

export function EventsProvider({ children }: { children: ReactNode }) {
  const [connected, setConnected] = useState(false);
  const [tick, setTick] = useState(0);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((kind: Toast["kind"], text: string) => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-3), { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 9000 : 4500);
  }, []);

  useEffect(() => {
    let es: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let closed = false;
    let lastId: number | null = null;
    const open = () => {
      const url = API_BASE + "/api/events" + (lastId !== null ? `?after_id=${lastId}` : "");
      es = new EventSource(url);
      es.addEventListener("hello", (e) => {
        setConnected(true);
        try {
          const d = JSON.parse((e as MessageEvent).data);
          if (lastId === null) lastId = d.last_id;
        } catch {}
      });
      es.onmessage = (e) => {
        try {
          const ev = JSON.parse(e.data) as ActivityEvent;
          lastId = ev.id;
          setEvents((prev) => [ev, ...prev].slice(0, 200));
          setTick((t) => t + 1);
        } catch {}
      };
      es.onerror = () => {
        setConnected(false);
        es?.close();
        if (!closed) retry = setTimeout(open, 4000);
      };
    };
    open();
    return () => {
      closed = true;
      es?.close();
      if (retry) clearTimeout(retry);
    };
  }, []);

  return <EventsCtx.Provider value={{ connected, tick, events, toasts, toast, dismiss }}>{children}</EventsCtx.Provider>;
}
