"use client";
import { useSyncExternalStore } from "react";

const subs = new Map<string, (cb: () => void) => () => void>();
function subscribe(query: string) {
  let s = subs.get(query);
  if (!s) {
    s = (cb: () => void) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    };
    subs.set(query, s);
  }
  return s;
}

export function useMedia(query: string): boolean {
  return useSyncExternalStore(subscribe(query), () => window.matchMedia(query).matches, () => true);
}

export const useIsDesktop = () => useMedia("(min-width: 1024px)");
