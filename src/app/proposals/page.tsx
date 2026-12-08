import { db } from "@/lib/db";
import type { Opportunity, ProposalDoc } from "@/lib/types";
import { PageHeader } from "@/components/ui";
import { ProposalStudio, type LibraryItem } from "@/components/proposal-studio";
import { aiConfigured } from "@/lib/ai/claude";

export const dynamic = "force-dynamic";

export default async function ProposalsPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const [docs, opps, lib] = await Promise.all([db.list<ProposalDoc>("proposals"), db.list<Opportunity>("opportunities"), db.get<{ id: string; items: LibraryItem[] }>("settings", "library")]);
  return (
    <div>
      <PageHeader title="AI Proposal Studio" sub="Drafts are generated only from your profile, library and the solicitation. Unsupported claims are flagged. Nothing is ever submitted for you." />
      <ProposalStudio
        docs={docs.sort((a, b) => (b.versions.at(-1)?.createdAt ?? "").localeCompare(a.versions.at(-1)?.createdAt ?? ""))}
        opportunities={opps.filter((o) => o.status !== "closed" && !o.signals.restricted).map((o) => ({ id: o.id, title: o.title }))}
        library={lib?.items ?? []}
        initialId={(await searchParams).id}
        aiReady={aiConfigured()}
      />
    </div>
  );
}
