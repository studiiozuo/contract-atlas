"use client";
import { setUI, useStore } from "@/lib/store/store";
import { Dialog, DialogContent } from "./ui/dialog";

export const SHORTCUTS: [string, string][] = [
  ["⌘K / Ctrl+K", "Focus the COMMANDER command bar"],
  ["/", "Filter current results by name"],
  ["S", "Start scan with the current settings"],
  ["J / K", "Next / previous business"],
  ["Enter", "Open the selected business"],
  ["Esc", "Close panel / exit full screen"],
  ["F", "Full-screen map"],
  ["M", "Map / satellite"],
  ["C", "Recenter on search origin"],
  ["[ / ]", "Toggle filters / results panel"],
  ["A", "Collapse / expand agent HQ"],
  ["P", "Sales pipeline"],
  [",", "Settings"],
  ["?", "This help"],
];

export function HelpDialog() {
  const open = useStore((s) => s.ui.helpOpen);
  return (
    <Dialog open={open} onOpenChange={(o) => setUI({ helpOpen: o })}>
      <DialogContent title="Keyboard shortcuts">
        <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-1.5 p-5 text-[13px]">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="rounded border border-line bg-panel-2 px-1.5 py-0.5 font-mono text-[11px]">{k}</kbd>
              </dt>
              <dd className="text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
