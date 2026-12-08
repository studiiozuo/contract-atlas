import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import type { ProposalDoc } from "@/lib/types";
import { mdToHtml } from "@/lib/markdown";
import { PrintButton } from "@/components/print-button";

export const dynamic = "force-dynamic";

// Print view: use the browser's "Save as PDF" for PDF export.
export default async function PrintProposal({ searchParams }: { searchParams: Promise<{ id?: string; v?: string }> }) {
  const { id, v } = await searchParams;
  const d = id ? await db.get<ProposalDoc>("proposals", id) : null;
  if (!d) notFound();
  const ver = d.versions.find((x) => x.version === Number(v)) ?? d.versions.at(-1)!;
  return (
    <div className="mx-auto max-w-3xl rounded border border-line bg-panel p-8">
      <div className="no-print mb-4 flex justify-end"><PrintButton /></div>
      <h1 className="text-xl font-semibold">{d.title}</h1>
      <div className="mb-4 text-xs text-muted">Version {ver.version} · {new Date(ver.createdAt).toLocaleString()} · DRAFT — requires human review before submission</div>
      <div className="prose-atlas text-sm" dangerouslySetInnerHTML={{ __html: mdToHtml(ver.markdown) }} />
    </div>
  );
}
