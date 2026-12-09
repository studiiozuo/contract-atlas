"use client";
import { useEffect, useRef, useState } from "react";
import { CornerDownLeft, Loader2, Sparkles } from "lucide-react";
import { useStore } from "@/lib/store/store";
import { submitCommand } from "@/lib/agents/orchestrator";
import { cn } from "@/lib/utils";

const EXAMPLES = [
  "Find plumbers within five miles of my location",
  "Show me restaurants without listed websites",
  "Find auto repair shops in Chino",
  "Discover clothing wholesalers in Los Angeles",
  "Find 4-star businesses with publicly listed phone numbers",
  "Show dentists within ten miles",
  "Compare nearby business categories",
  "Find businesses that match my PixelSpun campaign",
];

export function CommandBar() {
  const [text, setText] = useState("");
  const [focus, setFocus] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const nonce = useStore((s) => s.ui.commandFocusNonce);
  const cmd = useStore((s) => s.agents.commander.state);
  const ai = useStore((s) => s.status?.anthropic && s.useAi && s.mode === "live");
  const busy = cmd === "analyzing" || cmd === "searching";

  useEffect(() => {
    if (nonce) ref.current?.focus();
  }, [nonce]);

  const run = async (t: string) => {
    if (t.trim().length < 3) return;
    setText("");
    ref.current?.blur();
    await submitCommand(t.trim());
  };

  return (
    <div className="absolute left-2.5 right-14 top-2.5 z-20 lg:left-1/2 lg:right-auto lg:w-[min(560px,calc(100%-140px))] lg:-translate-x-1/2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(text);
        }}
        className={cn("glass flex h-10 items-center gap-2 rounded-xl border px-3 shadow-xl transition", focus ? "border-blue/60 ring-2 ring-blue/15" : "border-line")}
      >
        <Sparkles className={cn("size-4 shrink-0", busy ? "animate-pulse text-blue" : "text-muted")} />
        <input
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setFocus(true)}
          onBlur={() => setTimeout(() => setFocus(false), 150)}
          placeholder="Ask COMMANDER — “find roofers in Ontario within 10 miles”"
          aria-label="Command the agents in plain English"
          className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-muted/80"
          data-testid="command-input"
        />
        {busy ? (
          <Loader2 className="size-4 animate-spin text-blue" />
        ) : (
          <kbd className="hidden rounded border border-line px-1.5 text-[10px] text-muted sm:inline">⌘K</kbd>
        )}
        <button type="submit" className="grid size-7 place-items-center rounded-md bg-blue/15 text-blue disabled:opacity-40" disabled={text.trim().length < 3 || busy} aria-label="Send command">
          <CornerDownLeft className="size-3.5" />
        </button>
      </form>
      {focus && !text && (
        <div className="glass mt-1.5 overflow-hidden rounded-xl border border-line shadow-xl" role="listbox" aria-label="Example commands">
          <div className="flex items-center justify-between px-3 pt-2 text-[10.5px] uppercase tracking-wider text-muted">
            <span>Try</span>
            <span className="normal-case tracking-normal">{ai ? "Parsed by Claude" : "Rule parser (no AI cost)"} · you approve before any scan</span>
          </div>
          {EXAMPLES.map((e) => (
            <button
              key={e}
              role="option"
              aria-selected={false}
              onMouseDown={(ev) => {
                ev.preventDefault();
                void run(e);
              }}
              className="block w-full px-3 py-1.5 text-left text-[13px] hover:bg-panel-2"
            >
              {e}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
