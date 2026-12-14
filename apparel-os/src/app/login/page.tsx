"use client";
import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Button, Input, Field, Notice } from "@/components/ui";

function LoginForm() {
  const sp = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr("");
        const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
        if (r.ok) {
          const next = sp.get("next");
          location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
        } else {
          setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Sign-in failed");
          setBusy(false);
        }
      }}
    >
      <Field label="Email" hint="Leave blank to sign in as the owner"><Input value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder="owner" /></Field>
      <Field label="Password"><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus required /></Field>
      {err && <Notice tone="red">{err}</Notice>}
      <Button variant="primary" className="w-full" size="lg" loading={busy}>Sign in</Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-accent-fg"><svg viewBox="0 0 64 64" className="h-5 w-5" fill="currentColor"><path d="M20 18l8-4h8l8 4 8 6-5 7-5-3v22H22V28l-5 3-5-7z" /></svg></div>
          <div><div className="font-semibold">Graphic Tee AI</div><div className="text-xs text-muted">Sign in to the operating system</div></div>
        </div>
        <Suspense><LoginForm /></Suspense>
      </div>
    </div>
  );
}
