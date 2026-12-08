"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Btn, Card, inputCls, cn } from "./ui";
import { api } from "./client-utils";
import { date } from "@/lib/format";

type Found = { id: string; title: string; buyer: string; deadline?: string; status: string; query: string };
type Run = { status: string; error?: string; output?: { fetched: number; kept: number; new: number; found: Found[]; keywords: string[]; daysBack: number } };

/** Live keyword search of SAM.gov. Results are imported into the app, scored, and listed here. */
export function SamSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [days, setDays] = useState("90");
  const [busy, setBusy] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [err, setErr] = useState("");
  const phrases = q.split(",").map((s) => s.trim()).filter(Boolean);

  async function search() {
    setBusy(true);
    setErr("");
    setRun(null);
    try {
      const r = await api<{ run: Run }>("/api/agents/run", "POST", { agentId: "federal-scout", task: "search", input: { keywords: phrases, daysBack: Number(days) } });
      setRun(r.run);
      if (r.run.status === "failed") setErr(r.run.error ?? "Search failed");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Search failed");
    }
    setBusy(false);
  }

  const out = run?.output;
  return (
    <Card title="Search SAM.gov live" className="mb-3">
      <form
        className="flex flex-wrap items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (phrases.length && !busy) search();
        }}
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Words in the notice title, e.g. promotional, giveaway, recruiting items" className={cn(inputCls, "w-96")} aria-label="Search phrases" />
        <select value={days} onChange={(e) => setDays(e.target.value)} className={cn(inputCls, "w-auto")} aria-label="Posted within">
          <option value="30">Posted in last 30 days</option>
          <option value="90">Last 90 days</option>
          <option value="180">Last 6 months</option>
          <option value="364">Last 12 months</option>
        </select>
        <Btn type="submit" variant="primary" disabled={!phrases.length || busy}>{busy ? "Searching SAM.gov…" : "Search"}</Btn>
      </form>
      <p className="mt-1.5 text-[11px] text-muted">
        Matches words in notice titles. Separate up to 4 phrases with commas; each phrase uses one SAM.gov request from your key&apos;s daily allowance. Short words find more: “promotional” beats “promotional products”. Closed notices are skipped; results are added to the Radar and scored.
      </p>
      {err && (
        <p className="mt-2 text-xs text-neg">
          {err}
          {/rate limit|429/i.test(err) && " — your SAM.gov key has used its daily request allowance. Basic keys allow only a few requests per day; it resets tomorrow."}
        </p>
      )}
      {out && (
        <div className="mt-2">
          <p className="text-xs">
            Found <b>{out.kept}</b> open notice{out.kept === 1 ? "" : "s"} for {out.keywords.map((k) => `“${k}”`).join(", ")} in the last {out.daysBack} days{out.new ? ` · ${out.new} new to the app` : ""}.
            {out.kept === 0 && " Try a shorter or different word (e.g. “promotional”, “branded”, “giveaway”, “imprinted”, “swag”) or a longer period."}
          </p>
          {out.found.length > 0 && (
            <ul className="mt-1 max-h-72 overflow-y-auto text-xs">
              {out.found.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-2 border-b border-line/60 py-1.5">
                  <Link href={`/opportunities/${f.id}`} className="min-w-0 flex-1 hover:text-accent">
                    <span className="line-clamp-1 font-medium">{f.title}</span>
                    <span className="text-muted">{f.buyer}</span>
                  </Link>
                  <span className="whitespace-nowrap text-muted">{f.deadline ? `due ${date(f.deadline)}` : "no deadline"}</span>
                  <Badge tone={f.status === "open" ? "pos" : "neutral"}>{f.status === "open" ? "open" : "check"}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
