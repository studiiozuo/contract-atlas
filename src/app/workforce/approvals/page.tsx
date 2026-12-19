import { DecisionForm } from "@/components/pw/c-forms";
import { Empty, Kpi, PageTitle, Panel, Tag, ago, type PwTone } from "@/components/pw/ui";
import { currentStore } from "@/lib/pw/ops";
import { storeFor } from "@/lib/pw/store";
import { loadWorkspace } from "@/lib/pw/views";
import type { Approval, ApprovalKind } from "@/lib/pw/types";

export const dynamic = "force-dynamic";

const KIND: Record<ApprovalKind, { label: string; effect: string }> = {
  proposal_submission: { label: "Marketplace proposal submission", effect: "Approval marks the proposal ready. You submit it on the marketplace yourself, then mark it Submitted (no marketplace integration submits automatically)." },
  contract_acceptance: { label: "Contract acceptance", effect: "Approval activates the contract and starts the production engine. Accept the offer on the marketplace yourself." },
  client_message: { label: "External client message", effect: "Approval posts the message to the customer portal thread; for marketplace clients, send it yourself." },
  final_delivery: { label: "Final project delivery", effect: "Approval marks the project delivered and awards approved-task XP. Upload the deliverable on the marketplace/portal yourself." },
  purchase: { label: "Purchase", effect: "Records the decision. You make the purchase." },
  api_overage: { label: "Paid API usage above the daily cap", effect: "Approval raises today's cap by the stated amount and resumes blocked tasks." },
  customer_deployment: { label: "Deployment to customer infrastructure", effect: "Records the decision. Deployment is performed by the operator." },
  confidential_access: { label: "Access to confidential client information", effect: "Records the decision in the audit log." },
  permission_change: { label: "Permission change", effect: "Approval applies the tool / budget change to the agent. Agents can never change their own permissions." },
  agent_activation: { label: "New agent activation", effect: "Approval enables the billable agent (counts against the API cap)." },
  client_authorization: { label: "Client authorization for AI-assisted work", effect: "Approval confirms the client agreed to AI-assisted fulfillment and starts production; rejection cancels the project." },
  prompt_deployment: { label: "Prompt version deployment", effect: "Approval deploys the tested prompt revision (guardrails are re-validated)." },
  enable_live: { label: "Enable live workforce", effect: "Operator approval is one of the checks required before the live workforce can be enabled." },
};
const STATUS_TONE: Record<Approval["status"], PwTone> = { pending: "amber", approved: "emerald", rejected: "red", changes_requested: "violet" };

function PayloadView({ a }: { a: Approval }) {
  const p = a.payload ?? {};
  const cover = typeof p.coverLetter === "string" ? p.coverLetter : null;
  const body = typeof p.body === "string" ? p.body : null;
  const rest = Object.entries(p).filter(([k]) => !["coverLetter", "body", "patch"].includes(k));
  return (
    <div className="mt-2 space-y-2">
      <pre className="whitespace-pre-wrap rounded-lg bg-pw-panel2/70 p-2.5 text-[12px] text-pw-fg/90">{a.summary}</pre>
      {cover && <details open className="rounded-lg border border-pw-line p-2"><summary className="cursor-pointer text-[11.5px] uppercase tracking-wider text-pw-muted">Proposal draft{p.simulated ? " · SIMULATED" : ""}</summary><pre tabIndex={0} className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap text-[12px]">{cover}</pre></details>}
      {body && <div className="rounded-lg border border-pw-line p-2 text-[12px]"><div className="text-[11px] uppercase tracking-wider text-pw-muted">Message</div>{body}</div>}
      {p.patch !== undefined && <pre className="rounded-lg border border-pw-line p-2 text-[11.5px]">{JSON.stringify(p.patch, null, 2)}</pre>}
      {rest.length > 0 && <div className="flex flex-wrap gap-3 text-[11.5px] text-pw-muted">{rest.map(([k, v]) => <span key={k}>{k}: <span className="text-pw-fg">{String(v)}</span></span>)}</div>}
    </div>
  );
}

export default async function ApprovalsPage() {
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const liveApprovals = store.env === "live" ? [] : (await storeFor("live").list<Approval>("approvals")).filter((a) => a.kind === "enable_live");
  const all = [...w.approvals, ...liveApprovals].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pending = all.filter((a) => a.status === "pending");
  const history = all.filter((a) => a.status !== "pending");
  const groups = [...new Set(pending.map((a) => a.kind))];

  return (
    <div className="space-y-4">
      <PageTitle kicker="Approval Center" title="Human approvals" sub="Every external action — proposals, contracts, client messages, deliveries, purchases, overages, deployments, confidential access, permissions and activations — waits here. Approving records your decision; unless an authorized integration exists for that action, you then perform it yourself on the platform." />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Kpi label="Pending" value={pending.length} tone={pending.length ? "amber" : "fg"} />
        <Kpi label="Approved" value={history.filter((a) => a.status === "approved").length} tone="emerald" />
        <Kpi label="Rejected" value={history.filter((a) => a.status === "rejected").length} tone="red" />
        <Kpi label="Changes requested" value={history.filter((a) => a.status === "changes_requested").length} tone="violet" />
      </div>
      {pending.length === 0 && <Panel><Empty title="Nothing waiting for approval">Agents route every external action here.</Empty></Panel>}
      {groups.map((k) => (
        <Panel key={k} title={`${KIND[k].label} (${pending.filter((a) => a.kind === k).length})`}>
          <p className="mb-3 text-[12px] text-pw-muted">{KIND[k].effect}</p>
          <div className="space-y-3">
            {pending.filter((a) => a.kind === k).map((a) => (
              <div key={a.id} className="rounded-xl border border-pw-amber/30 bg-pw-panel2/40 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-[14px] font-semibold">{a.title}</span>
                  {a.kind === "enable_live" && <Tag tone="emerald">Live environment</Tag>}
                  <span className="text-[11.5px] text-pw-muted">requested by <span className="font-mono text-pw-violet-hi">{a.requestedBy}</span> · {ago(a.createdAt)}</span>
                </div>
                <PayloadView a={a} />
                <DecisionForm id={a.id} action={a.kind === "enable_live" ? "decide_live" : "decide_approval"} allowChanges={a.kind !== "enable_live"} />
              </div>
            ))}
          </div>
        </Panel>
      ))}
      <Panel title={`Decision history (${history.length})`} pad={false}>
        <ul className="divide-y divide-pw-line">
          {history.slice(0, 60).map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 px-4 py-2 text-[12.5px]">
              <Tag tone={STATUS_TONE[a.status]}>{a.status.replace("_", " ")}</Tag>
              <span className="min-w-0 flex-1 truncate">{a.title}</span>
              <span className="text-[11.5px] text-pw-muted">{KIND[a.kind].label} · by {a.decidedBy ?? "—"} · {a.decidedAt ? new Date(a.decidedAt).toLocaleString() : ""}</span>
              {a.decisionNote && <span className="w-full pl-1 text-[11.5px] text-pw-muted">“{a.decisionNote}”</span>}
            </li>
          ))}
          {history.length === 0 && <li className="px-4 py-3 text-[12.5px] text-pw-muted">No decisions yet.</li>}
        </ul>
      </Panel>
    </div>
  );
}
