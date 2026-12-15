import { z } from "zod";
import { draftProblems, type MessageType } from "@sp/db";

export type Identity = {
  studioName: string;
  senderName: string;
  senderEmail: string;
  postalAddress: string;
  portfolioUrl: string;
};

// Values the seed data ships with. Mail must not go out under them.
const SAMPLE_VALUES = [/\[[^\]]*\]/, /^your name$/i, /yourstudio\.com$/i, /123 example st/i, /your-portfolio\.example/i, /\.example(\/|$)/i];

/** Reasons the studio identity isn't ready to put on real email (CAN-SPAM: honest sender, real address). */
export function identityProblems(s: Identity | null): string[] {
  if (!s) return ["Settings are missing"];
  const out: string[] = [];
  const check = (label: string, value: string) => {
    if (!value.trim()) out.push(`${label} is empty`);
    else if (SAMPLE_VALUES.some((re) => re.test(value.trim()))) out.push(`${label} still holds a placeholder ("${value}")`);
  };
  check("Studio name", s.studioName);
  check("Sender name", s.senderName);
  check("Sender email", s.senderEmail);
  check("Postal address", s.postalAddress);
  check("Portfolio URL", s.portfolioUrl);
  if (s.senderEmail && !z.email().safeParse(s.senderEmail).success) out.push("Sender email isn't a valid address");
  if (s.portfolioUrl && !/^https?:\/\//.test(s.portfolioUrl)) out.push("Portfolio URL must start with http:// or https://");
  return out;
}

export type Rendered = { subject: string; text: string; problems: string[] };

/** Fill the placeholders. Plain text only: no HTML, no tracking pixels, no link rewriting. */
export function renderMessage(
  msg: { type: MessageType; subject: string; body: string },
  id: Identity,
  unsubscribeUrl: string,
): Rendered {
  const problems = [...draftProblems(msg.type, msg.subject, msg.body).map((p) => p.message), ...identityProblems(id)];
  const values: Record<string, string> = {
    senderName: id.senderName,
    studioName: id.studioName,
    postalAddress: id.postalAddress,
    unsubscribeUrl,
    portfolioUrl: id.portfolioUrl,
  };
  const fill = (s: string) => s.replace(/\{\{(\w+)\}\}/g, (m, k: string) => values[k] ?? m);
  const subject = fill(msg.subject).replace(/[\r\n]+/g, " ").trim();
  const text = fill(msg.body).replace(/\r\n?/g, "\n").trim() + "\n";
  if (/\{\{\w+\}\}/.test(subject + text)) problems.push("Some placeholders were left unfilled");
  if (!text.includes(id.postalAddress)) problems.push("The postal address is missing from the email");
  if (!text.includes(unsubscribeUrl)) problems.push("The unsubscribe link is missing from the email");
  return { subject, text, problems: [...new Set(problems)] };
}
