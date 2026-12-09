"use client";
import { useEffect } from "react";
import { get, set, setUI } from "@/lib/store/store";
import { filterRows } from "@/lib/store/selectors";
import { scoreBusiness } from "@/lib/scoring";
import { requestScan } from "@/lib/agents/orchestrator";

export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = get();
      const t = e.target as HTMLElement;
      const typing = t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setUI({ commandFocusNonce: s.ui.commandFocusNonce + 1, mobileTab: "map" });
        return;
      }
      if (e.key === "Escape") {
        if (s.ui.fullscreen) setUI({ fullscreen: false });
        else if (s.detailOpen) set({ detailOpen: false });
        else if (s.selectedId) set({ selectedId: null });
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      const anyDialog = s.ui.settingsOpen || s.ui.pipelineOpen || s.ui.helpOpen || s.ui.compareOpen;
      if (anyDialog) return;
      const k = e.key;
      const rowsNav = () => filterRows(s.businesses.map((b) => ({ ...b, score: scoreBusiness(b) })), s.filters, s.sort, s.query);
      switch (k) {
        case "/":
          e.preventDefault();
          setUI({ searchFocusNonce: s.ui.searchFocusNonce + 1 });
          break;
        case "f":
          setUI({ fullscreen: !s.ui.fullscreen });
          break;
        case "m":
          setUI({ mapType: s.ui.mapType === "roadmap" ? "satellite" : "roadmap" });
          break;
        case "c":
          setUI({ recenterNonce: s.ui.recenterNonce + 1 });
          break;
        case "[":
          setUI({ leftOpen: !s.ui.leftOpen });
          break;
        case "]":
          setUI({ rightOpen: !s.ui.rightOpen });
          break;
        case "a":
          setUI({ agentsOpen: !s.ui.agentsOpen });
          break;
        case "p":
          setUI({ pipelineOpen: true });
          break;
        case ",":
          setUI({ settingsOpen: true });
          break;
        case "?":
          setUI({ helpOpen: true });
          break;
        case "s":
          void requestScan(s.params, { origin: "manual" });
          break;
        case "j":
        case "k": {
          const rows = rowsNav();
          if (!rows.length) break;
          const i = rows.findIndex((r) => r.id === s.selectedId);
          const next = k === "j" ? Math.min(rows.length - 1, i + 1) : Math.max(0, i < 0 ? 0 : i - 1);
          set({ selectedId: rows[next].id, detailOpen: false });
          break;
        }
        case "Enter":
          if (s.selectedId) set({ detailOpen: true });
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
