"use client";
// Direct-client communication: draft a reply with an agent, then queue it for human approval. Nothing is sent directly.
import { useState } from "react";
import { useAct } from "./act";
import { SimTag, Tag, btn, cx, input } from "./ui";

export function OrderReply({ orderId, customerName, lastCustomerMessage, agentId, agentLabel, agentActive }: { orderId: string; customerName: string; lastCustomerMessage?: string; agentId: string; agentLabel: string; agentActive: boolean }) {
  const drafting = useAct();
  const sending = useAct();
  const [body, setBody] = useState("");
  const [sim, setSim] = useState(false);
  const [queued, setQueued] = useState(false);
  return (
    <div className="space-y-2">
      <textarea rows={4} className={input} value={body} onChange={(e) => { setBody(e.target.value); setQueued(false); }} placeholder={`Reply to ${customerName}… (or draft one with ${agentLabel})`} />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={drafting.busy || !agentActive}
          title={agentActive ? undefined : `${agentLabel} is not activated`}
          className={cx(btn.base, btn.ghost)}
          onClick={async () => {
            const prompt = `Draft a short, honest, professional reply from PixelSpun to customer ${customerName}. Do not promise anything not already agreed. ${lastCustomerMessage ? `Their latest message: """${lastCustomerMessage.slice(0, 2000)}"""` : "Give them a status update on their order."}`;
            const r = await drafting.run<{ text: string; simulated: boolean }>("draft_text", { agentId, purpose: "Customer reply for a direct order", prompt });
            if (r) { setBody(r.text); setSim(r.simulated); setQueued(false); }
          }}
        >
          {drafting.busy ? "Drafting…" : "Draft reply"}
        </button>
        <button
          type="button"
          disabled={sending.busy || body.trim().length < 2 || queued}
          className={cx(btn.base, btn.primary)}
          onClick={async () => {
            const r = await sending.run("send_client_message", { orderId, body: body.trim() });
            if (r) setQueued(true);
          }}
        >
          {sending.busy ? "Queuing…" : "Send (requires approval)"}
        </button>
        {sim && <SimTag />}
        {!agentActive && <Tag tone="amber">{agentLabel} not activated</Tag>}
        {queued && <span className="text-[12px] text-pw-emerald">Queued in the Approval Center — sent only once you approve it.</span>}
      </div>
      {(drafting.error || sending.error) && <div className="text-[12px] text-pw-red">{drafting.error || sending.error}</div>}
    </div>
  );
}
