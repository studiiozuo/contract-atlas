"use client";
import { useState } from "react";
import { btn, inputCls, Spinner } from "./client";

export function LoginForm({ next }: { next: string }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const password = String(new FormData(e.currentTarget).get("password") ?? "");
        const r = await fetch("/api/auth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
        if (r.ok) location.href = next;
        else {
          setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Sign-in failed");
          setBusy(false);
        }
      }}
    >
      <label className="block">
        <span className="mb-1 block text-[12.5px] font-medium">Password</span>
        <input name="password" type="password" autoComplete="current-password" required autoFocus className={inputCls} />
      </label>
      <button disabled={busy} className={`${btn.base} ${btn.primary} w-full py-2`}>{busy && <Spinner />}Sign in</button>
      {err && <p className="text-[12.5px] text-red-600">{err}</p>}
    </form>
  );
}
