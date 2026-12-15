import "server-only";
// Outbound email through Resend (https://resend.com/docs/api-reference/emails/send-email).
// Only ever called for an outreach message the operator has approved, after compliance checks.
import { take } from "../ratelimit";
import { recordUsage } from "../services";

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY);

export async function sendEmail(opts: { from: string; to: string; replyTo?: string; subject: string; text: string; unsubscribeUrl: string }): Promise<{ id: string }> {
  if (!emailConfigured()) throw new Error("RESEND_API_KEY is not configured");
  await take("resend");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: opts.from,
      to: [opts.to],
      reply_to: opts.replyTo || undefined,
      subject: opts.subject,
      text: opts.text,
      headers: {
        "List-Unsubscribe": `<${opts.unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  await recordUsage({ provider: "resend", units: 1, costUsd: 0, cached: false, detail: `email ${res.status}` });
  if (!res.ok || !json.id) throw new Error(`Resend error ${res.status}: ${json.message ?? "unknown"}`);
  return { id: json.id };
}
