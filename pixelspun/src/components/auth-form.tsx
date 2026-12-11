"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, errText } from "./api";
import { Button, Card, Field, Input } from "./ui";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api(`/api/auth/${mode}`, { method: "POST", json: f });
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
      router.refresh();
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
    }
  }
  return (
    <Card className="p-5">
      <h1 className="mb-4 text-lg font-semibold">{mode === "login" ? "Sign in" : "Create your workforce"}</h1>
      <form onSubmit={submit} className="space-y-3">
        {mode === "signup" && (
          <>
            <Field label="Your name"><Input name="display_name" required maxLength={100} autoComplete="name" /></Field>
            <Field label="Organization name"><Input name="org_name" required maxLength={100} defaultValue="PixelSpun" /></Field>
          </>
        )}
        <Field label="Email"><Input name="email" type="email" required autoComplete="email" /></Field>
        <Field label="Password" hint={mode === "signup" ? "At least 10 characters." : undefined}>
          <Input name="password" type="password" required minLength={mode === "signup" ? 10 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} />
        </Field>
        {err && <p role="alert" className="whitespace-pre-line rounded-lg border border-err/40 bg-err/10 p-2 text-xs text-err">{err}</p>}
        <Button variant="primary" className="w-full" disabled={busy}>{busy ? "Working…" : mode === "login" ? "Sign in" : "Create account"}</Button>
      </form>
      <p className="mt-4 text-center text-xs text-muted">
        {mode === "login" ? <>No account? <Link className="text-accent-2" href="/signup">Create one</Link></> : <>Have an account? <Link className="text-accent-2" href="/login">Sign in</Link></>}
      </p>
    </Card>
  );
}
