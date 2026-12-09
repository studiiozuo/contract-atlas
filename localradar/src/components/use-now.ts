"use client";
import { useEffect, useState } from "react";

/** A clock that re-renders every `ms` while `active` — keeps Date.now() out of render. */
export function useNow(ms = 500, active = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms, active]);
  return now;
}
