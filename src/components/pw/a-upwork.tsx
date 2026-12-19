"use client";
import Link from "next/link";
import { useState } from "react";
import { ActionButton } from "./act";
import { ContractIntake, DraftTool } from "./a-tools";
import { Panel, SimTag, Tag, cx, usd } from "./ui";
import { UPWORK_STAGES, type PipelineStage } from "@/lib/pw/types";

export interface BoardCard {
  id: string;
  kind: "opportunity" | "proposal" | "contract";
  stage: PipelineStage;
  title: string;
  valueUsd: number;
  sub: string;
  opportunityId?: string;
  category?: string;
  contractStatus?: string;
  projectId?: string;
  proposal?: { coverLetter: string; needsInput: string[]; portfolioItems: string[]; connectsCost: number; approvalStatus: string | null; submittedAt: string | null; outcome: string | null; rawStage: PipelineStage; requirements: string[] };
}

const LABEL: Record<PipelineStage, string> = {
  DISCOVERED: "Discovered", QUALIFIED: "Qualified", PROPOSAL_DRAFTED: "Proposal drafted", APPROVAL_REQUIRED: "Approval required", SUBMITTED: "Submitted", INTERVIEW: "Interview / offer",
  CONTRACTED: "Contracted", IN_PRODUCTION: "In production", QUALITY_REVIEW: "Quality review", DELIVERY_APPROVAL: "Delivery approval", DELIVERED: "Delivered", PAYMENT_CONFIRMED: "Payment confirmed",
};
const GATE: Partial<Record<PipelineStage, string>> = { APPROVAL_REQUIRED: "Human gate", CONTRACTED: "Human gate", DELIVERY_APPROVAL: "Human gate" };

function ProposalDetail({ c, drafter }: { c: BoardCard; drafter: { id: string; label: string; active: boolean } }) {
  const p = c.proposal!;
  const approved = p.approvalStatus === "approved";
  const simulated = /SIMULATED OUTPUT/.test(p.coverLetter);
  return (
    <div className="space-y-3">
      <div>
        <div className="flex flex-wrap gap-1.5"><Tag tone="cyan">{LABEL[c.stage]}</Tag>{p.approvalStatus && <Tag tone={approved ? "emerald" : p.approvalStatus === "pending" ? "amber" : "red"}>Approval: {p.approvalStatus.replace("_", " ")}</Tag>}{simulated && <SimTag />}</div>
        <h3 className="mt-1.5 font-display text-[16px] font-semibold">{c.title}</h3>
        <div className="mt-1 text-[12.5px] text-pw-muted">Price {usd(c.valueUsd)} · {p.connectsCost} Connects · drafted by {c.sub.split(" · ")[0]}</div>
      </div>
      {p.needsInput.length > 0 && (
        <div className="rounded-lg border border-pw-amber/40 bg-pw-amber/10 px-3 py-2 text-[12px] text-pw-amber">
          <div className="font-semibold">Needs input before submission</div>
          <ul className="list-disc pl-4">{p.needsInput.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
      )}
      <div>
        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-pw-muted">Cover letter</div>
        <pre tabIndex={0} className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-pw-line bg-pw-panel2/60 p-3 font-pw text-[12.5px] leading-relaxed">
          {p.coverLetter.split(/(\[NEEDS INPUT[^\]]*\])/).map((part, i) => (part.startsWith("[NEEDS INPUT") ? <mark key={i} className="rounded bg-pw-amber/25 px-0.5 text-pw-amber">{part}</mark> : part))}
        </pre>
      </div>
      <div className="text-[12.5px]"><span className="text-pw-muted">Portfolio items: </span>{p.portfolioItems.length ? p.portfolioItems.join(", ") : <span className="text-pw-amber">none supplied — the draft does not mention past work</span>}</div>
      <div className="flex flex-wrap gap-2 border-t border-pw-line pt-3">
        {p.approvalStatus === "pending" && <Link href="/workforce/approvals" className="rounded-lg border border-pw-amber/50 px-3 py-1.5 text-[12.5px] font-semibold text-pw-amber">Review in Approval Center →</Link>}
        {approved && !p.submittedAt && <ActionButton action="proposal_submitted" input={{ id: c.id }} variant="primary" confirm="Confirm you submitted this approved proposal on Upwork yourself.">I submitted it on Upwork</ActionButton>}
        {p.submittedAt && !p.outcome && (
          <>
            <ActionButton action="proposal_outcome" input={{ id: c.id, outcome: "won" }} variant="success">Won</ActionButton>
            <ActionButton action="proposal_outcome" input={{ id: c.id, outcome: "lost" }}>Lost</ActionButton>
            <ActionButton action="proposal_outcome" input={{ id: c.id, outcome: "no_response" }}>No response</ActionButton>
          </>
        )}
      </div>
      {p.submittedAt && !c.contractStatus && (
        <div className="border-t border-pw-line pt-3">
          <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-pw-muted">Record contract offer</div>
          <ContractIntake marketplace="upwork" proposalId={c.id} opportunityId={c.opportunityId} defaultTitle={c.title} defaultValue={c.valueUsd} defaultCategory={c.category} />
        </div>
      )}
      {p.submittedAt && (
        <div className="border-t border-pw-line pt-3">
          <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-pw-muted">Interview preparation</div>
          <DraftTool agentId={drafter.id} agentLabel={drafter.label} agentActive={drafter.active} presets={[{ key: "interview", label: "Interview prep", purpose: "Prepare interview notes for this Upwork job: likely client questions, honest answers based only on our verified qualifications, clarifying questions to ask, and scope risks.", placeholder: `Job: ${c.title}\nRequirements: ${p.requirements.join("; ")}` }]} />
        </div>
      )}
    </div>
  );
}

export function UpworkBoard({ cards, drafter }: { cards: BoardCard[]; drafter: { id: string; label: string; active: boolean } }) {
  const [sel, setSel] = useState<string | undefined>(cards.find((c) => c.kind === "proposal")?.id);
  const selected = cards.find((c) => c.id === sel);
  return (
    <div className="space-y-4">
      <Panel title="Pipeline" pad={false} action={<span className="text-[11px] text-pw-muted">Scroll sideways · stages derived from recorded data</span>}>
        <div className="flex gap-2.5 overflow-x-auto p-3">
          {UPWORK_STAGES.map((s, i) => {
            const col = cards.filter((c) => c.stage === s);
            return (
              <div key={s} className="w-56 shrink-0 rounded-lg border border-pw-line bg-pw-panel2/40">
                <div className="flex items-center justify-between gap-1 border-b border-pw-line px-2.5 py-2">
                  <span className="truncate text-[11px] font-semibold uppercase tracking-wider"><span className="text-pw-muted">{i + 1}.</span> {LABEL[s]}</span>
                  <span className="flex items-center gap-1">{GATE[s] && <Tag tone="amber">Gate</Tag>}<span className="text-[11px] tabular-nums text-pw-muted">{col.length}</span></span>
                </div>
                <div className="max-h-80 space-y-1.5 overflow-y-auto p-1.5">
                  {col.map((c) => (
                    <button key={c.id} onClick={() => setSel(c.id)} className={cx("w-full rounded-md border bg-pw-panel p-2 text-left", c.id === sel ? "border-pw-violet" : "border-pw-line hover:border-pw-violet/50")}>
                      <div className="line-clamp-2 text-[12px] font-medium leading-snug">{c.title}</div>
                      <div className="mt-1 flex items-center justify-between gap-1 text-[11px] text-pw-muted"><span className="truncate">{c.kind === "opportunity" ? "Listing" : c.kind === "proposal" ? "Proposal" : "Contract"} · {c.sub}</span><span className="tabular-nums text-pw-fg">{usd(c.valueUsd, true)}</span></div>
                    </button>
                  ))}
                  {col.length === 0 && <div className="py-3 text-center text-[11px] text-pw-muted/60">—</div>}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>
      <Panel title="Selected">
        {!selected ? <div className="text-[12.5px] text-pw-muted">Select a card.</div> : selected.kind === "proposal" ? <ProposalDetail key={selected.id} c={selected} drafter={drafter} /> : (
          <div className="space-y-2 text-[12.5px]">
            <h3 className="font-display text-[16px] font-semibold">{selected.title}</h3>
            <div className="text-pw-muted">{selected.sub} · {usd(selected.valueUsd)} · {LABEL[selected.stage]}</div>
            <div className="flex flex-wrap gap-2">
              {selected.opportunityId && <Link className="text-pw-cyan" href={`/workforce/radar?id=${selected.opportunityId}`}>Open in Opportunity Radar →</Link>}
              {selected.projectId && <Link className="text-pw-cyan" href={`/workforce/projects?id=${selected.projectId}`}>Open project →</Link>}
              {selected.contractStatus === "pending_acceptance" && <Link className="text-pw-amber" href="/workforce/approvals">Acceptance awaiting approval →</Link>}
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
