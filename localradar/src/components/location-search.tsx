"use client";
import { useEffect, useRef, useState } from "react";
import { Crosshair, Loader2, MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { get, set, useStore } from "@/lib/store/store";
import { api } from "@/lib/agents/api";
import { geocodeQuery, refreshUsage, requestGeolocation } from "@/lib/agents/orchestrator";
import type { LatLng } from "@/lib/types";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";

type Suggestion = { label: string; location?: LatLng; placeId?: string };

export function setOrigin(label: string, center: LatLng) {
  set((s) => ({ params: { ...s.params, locationLabel: label, center }, mapCenter: center }));
}

export function LocationSearch({ compact, onDone }: { compact?: boolean; onDone?: () => void }) {
  const mode = useStore((s) => s.mode);
  const geo = useStore((s) => s.geoStatus);
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const session = useRef<string>("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 3) {
      return;
    }
    // Live autocomplete is billed per request — debounce generously.
    timer.current = setTimeout(async () => {
      if (!session.current) session.current = crypto.randomUUID();
      try {
        const r = await api<{ suggestions: Suggestion[] }>(`/api/autocomplete?q=${encodeURIComponent(q)}&mode=${mode}&session=${session.current}`);
        setItems(r.suggestions);
        setActive(0);
        setOpen(true);
        if (mode === "live") void refreshUsage();
      } catch (e) {
        setItems([]);
        if (mode === "live") toast.error((e as Error).message);
      }
    }, mode === "live" ? 450 : 150);
    return () => clearTimeout(timer.current);
  }, [q, mode]);

  async function choose(s: Suggestion) {
    setOpen(false);
    setBusy(true);
    try {
      let loc = s.location;
      let label = s.label;
      if (!loc && s.placeId) {
        const r = await api<{ label: string; location: LatLng }>(`/api/places/location?id=${encodeURIComponent(s.placeId)}&session=${session.current}`);
        loc = r.location;
        label = s.label || r.label;
        session.current = "";
      }
      if (loc) {
        setOrigin(label, loc);
        setQ("");
        onDone?.();
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (open && items[active]) return choose(items[active]);
    if (q.trim().length < 2) return;
    setBusy(true);
    try {
      const hit = await geocodeQuery(q.trim());
      if (!hit) toast.error(`No match for “${q}”${mode === "demo" ? " in the built-in demo city list" : ""}.`);
      else {
        setOrigin(hit.label, hit.location);
        setQ("");
        setOpen(false);
        onDone?.();
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function locateMe() {
    const loc = await requestGeolocation();
    if (loc) {
      setOrigin("My location", loc);
      onDone?.();
    }
  }

  return (
    <div className="relative">
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <MapPin className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
          <Input
            aria-label="City, address or ZIP code"
            placeholder="City, address or ZIP"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              if (e.target.value.trim().length < 3) setOpen(false);
            }}
            onFocus={() => items.length && setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") setActive((a) => Math.min(items.length - 1, a + 1));
              else if (e.key === "ArrowUp") setActive((a) => Math.max(0, a - 1));
              else if (e.key === "Enter") void submit();
              else if (e.key === "Escape") setOpen(false);
            }}
            className="pl-8"
            role="combobox"
            aria-expanded={open}
            aria-controls="loc-suggestions"
            data-testid="location-input"
          />
          {busy && <Loader2 className="absolute right-2 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-muted" />}
        </div>
        <Button variant="secondary" size="icon" onClick={() => void submit()} aria-label="Set location">
          <Search />
        </Button>
      </div>
      {!compact && (
        <Button variant="ghost" size="sm" className="mt-1.5 w-full justify-start text-blue" onClick={() => void locateMe()} disabled={geo === "prompting"} data-testid="use-my-location">
          <Crosshair /> {geo === "prompting" ? "Waiting for permission…" : "Use my current location"}
        </Button>
      )}
      {geo === "denied" && !compact && <p className="mt-1 text-[11px] text-amber">Location permission denied. Type a city or ZIP instead.</p>}
      {open && items.length > 0 && (
        <ul id="loc-suggestions" role="listbox" className="absolute left-0 right-0 top-9 z-50 overflow-hidden rounded-lg border border-line bg-panel shadow-xl">
          {items.map((s, i) => (
            <li
              key={`${s.label}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                void choose(s);
              }}
              className={cn("flex cursor-pointer items-center gap-2 px-2.5 py-1.5 text-[13px]", i === active && "bg-panel-2")}
            >
              <MapPin className="size-3.5 text-muted" />
              {s.label}
            </li>
          ))}
          <li className="border-t border-line px-2.5 py-1 text-[10px] text-muted">{mode === "live" ? "Suggestions by Google" : "Built-in demo city list (no API calls)"}</li>
        </ul>
      )}
    </div>
  );
}

export function currentOriginLabel() {
  return get().params.locationLabel;
}
