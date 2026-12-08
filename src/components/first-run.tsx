"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Btn, Card } from "./ui";
import { api } from "./client-utils";

export function FirstRun({ integrations }: { integrations: { anthropic: boolean; samGov: boolean } }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Card title="Welcome to Contract Atlas">
      <ol className="list-decimal space-y-1 pl-5 text-xs">
        <li><Link href="/settings" className="text-accent">Complete your company profile</Link>: NAICS codes, cash, credentials. Scoring depends on it.</li>
        <li><Link href="/integrations" className="text-accent">Connect data sources</Link>: SAM.gov key {integrations.samGov ? "✓" : "(missing)"}, Anthropic key {integrations.anthropic ? "✓" : "(missing)"}. USAspending needs no key.</li>
        <li>Run the <Link href="/agents" className="text-accent">Federal Scout</Link> to import live solicitations.</li>
      </ol>
      <div className="mt-3 flex items-center gap-2">
        <Btn
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await api("/api/sample", "POST");
            router.refresh();
            setBusy(false);
          }}
        >
          Explore with sample data
        </Btn>
        <span className="text-[11px] text-muted">Sample records are clearly labelled and can be removed in Settings.</span>
      </div>
    </Card>
  );
}
