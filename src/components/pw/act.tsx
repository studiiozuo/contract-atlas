"use client";
// Client helpers for the workforce command endpoint.
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { btn, cx } from "./ui";

export async function act<T = unknown>(action: string, input: Record<string, unknown> = {}): Promise<T> {
  const r = await fetch("/api/workforce/actions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, input }) });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; result?: T; error?: string };
  if (!r.ok || !j.ok) throw new Error(j.error ?? `Request failed (${r.status})`);
  return j.result as T;
}

/** Run an action, refresh server components, expose busy/error state. */
export function useAct() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const run = async <T,>(action: string, input: Record<string, unknown> = {}): Promise<T | undefined> => {
    setBusy(true);
    setError(null);
    try {
      const r = await act<T>(action, input);
      start(() => router.refresh());
      return r;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return { run, busy, error, setError };
}

export function ActionButton({ action, input, children, variant = "ghost", confirm, className, onDone, title }: { action: string; input?: Record<string, unknown>; children: ReactNode; variant?: keyof typeof btn; confirm?: string; className?: string; onDone?: (r: unknown) => void; title?: string }) {
  const { run, busy, error } = useAct();
  return (
    <span className="inline-flex flex-col items-start">
      <button
        type="button"
        title={title}
        disabled={busy}
        className={cx(btn.base, btn[variant === "base" ? "ghost" : variant], className)}
        onClick={async () => {
          if (confirm && !window.confirm(confirm)) return;
          const r = await run(action, input);
          if (r !== undefined) onDone?.(r);
        }}
      >
        {busy ? "Working…" : children}
      </button>
      {error && <span className="mt-1 max-w-xs text-[11px] text-pw-red">{error}</span>}
    </span>
  );
}
