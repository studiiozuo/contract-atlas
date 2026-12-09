"use client";
import { useState } from "react";

export default function Login() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  return (
    <div className="grid min-h-screen place-items-center">
      <form
        className="w-72 rounded-md border border-line bg-panel p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
          if (r.ok) window.location.href = new URLSearchParams(window.location.search).get("next") ?? "/feed";
          else setErr("Invalid password");
        }}
      >
        <div className="mb-4 text-center">
          <div className="text-base font-semibold">Contract Atlas</div>
          <div className="text-[10px] uppercase tracking-widest text-muted">Discover · Analyze · Acquire</div>
        </div>
        <input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password" className="w-full rounded border border-line bg-panel-2 px-2 py-1.5 text-sm outline-none focus:border-accent" />
        {err && <div className="mt-2 text-xs text-neg">{err}</div>}
        <button className="mt-3 w-full rounded bg-accent py-1.5 text-sm font-medium text-white">Sign in</button>
      </form>
    </div>
  );
}
