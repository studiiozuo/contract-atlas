import "server-only";
// Gmail API adapter (server-side only). Uses an OAuth refresh token for the founder's own mailbox.
// Required env: GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_SENDER.
// Scopes needed when minting the refresh token: gmail.send and gmail.readonly.
import { take } from "../ratelimit";

export function gmailConfigured() {
  return Boolean(process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN && process.env.GMAIL_SENDER);
}
export const GMAIL_ENV = ["GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN", "GMAIL_SENDER"];

let cached: { token: string; exp: number } | null = null;
async function accessToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: process.env.GMAIL_CLIENT_ID!,
      client_secret: process.env.GMAIL_CLIENT_SECRET!,
      refresh_token: process.env.GMAIL_REFRESH_TOKEN!,
    }),
  });
  const j = (await r.json()) as { access_token?: string; expires_in?: number; error_description?: string; error?: string };
  if (!r.ok || !j.access_token) throw new Error(`Gmail auth failed: ${j.error_description ?? j.error ?? r.status}`);
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return j.access_token;
}

async function gmail<T>(path: string, init?: RequestInit): Promise<T> {
  await take("gmail");
  const r = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!r.ok) throw new Error(`Gmail ${path.split("?")[0]} → ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return (await r.json()) as T;
}

const b64url = (s: string) => Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const encodeHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`);

export function buildMime(m: { from: string; to: string; subject: string; body: string; inReplyTo?: string; references?: string }) {
  if (/[\r\n]/.test(m.to + m.subject + m.from)) throw new Error("Header injection rejected");
  const lines = [
    `From: ${m.from}`,
    `To: ${m.to}`,
    `Subject: ${encodeHeader(m.subject)}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: 8bit",
    ...(m.inReplyTo ? [`In-Reply-To: ${m.inReplyTo}`, `References: ${m.references ?? m.inReplyTo}`] : []),
    "",
    m.body,
  ];
  return lines.join("\r\n");
}

export async function sendEmail(m: { to: string; subject: string; body: string; threadId?: string }): Promise<{ id: string; threadId: string }> {
  let inReplyTo: string | undefined;
  if (m.threadId) {
    const t = await getThread(m.threadId).catch(() => null);
    inReplyTo = t?.messages.at(-1)?.messageIdHeader;
  }
  const raw = b64url(buildMime({ from: process.env.GMAIL_SENDER!, to: m.to, subject: m.subject, body: m.body, inReplyTo }));
  return gmail<{ id: string; threadId: string }>("messages/send", { method: "POST", body: JSON.stringify({ raw, ...(m.threadId ? { threadId: m.threadId } : {}) }) });
}

interface Part {
  mimeType?: string;
  body?: { data?: string };
  parts?: Part[];
  headers?: { name: string; value: string }[];
}
function textOf(p: Part): string {
  if (p.mimeType === "text/plain" && p.body?.data) return Buffer.from(p.body.data, "base64url").toString("utf8");
  for (const c of p.parts ?? []) {
    const t = textOf(c);
    if (t) return t;
  }
  if (p.mimeType === "text/html" && p.body?.data) return Buffer.from(p.body.data, "base64url").toString("utf8").replace(/<[^>]+>/g, " ");
  return "";
}
/** Remove the quoted earlier conversation so classification only sees the new reply. */
export function stripQuoted(text: string): string {
  const cut = text.search(/\n(On .{5,200}wrote:|-{2,} ?Original Message|From: .+\nSent: )/i);
  return (cut > 0 ? text.slice(0, cut) : text)
    .split("\n")
    .filter((l) => !l.startsWith(">"))
    .join("\n")
    .trim();
}

export interface GmailMessage {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  messageIdHeader?: string;
  text: string;
  labelIds: string[];
}
export async function getThread(threadId: string): Promise<{ id: string; messages: GmailMessage[] }> {
  const t = await gmail<{ id: string; messages: { id: string; threadId: string; internalDate: string; labelIds?: string[]; payload: Part }[] }>(`threads/${threadId}?format=full`);
  return {
    id: t.id,
    messages: t.messages.map((m) => {
      const h = (n: string) => m.payload.headers?.find((x) => x.name.toLowerCase() === n)?.value ?? "";
      return {
        id: m.id,
        threadId: m.threadId,
        from: h("from"),
        to: h("to"),
        subject: h("subject"),
        date: new Date(Number(m.internalDate)).toISOString(),
        messageIdHeader: h("message-id") || undefined,
        text: stripQuoted(textOf(m.payload)).slice(0, 8000),
        labelIds: m.labelIds ?? [],
      };
    }),
  };
}

/** Messages from a given address since a date (to catch replies that started a new thread). */
export async function searchFrom(email: string, afterIso: string): Promise<string[]> {
  const after = Math.floor(new Date(afterIso).getTime() / 1000);
  const q = encodeURIComponent(`from:${email} after:${after}`);
  const r = await gmail<{ messages?: { id: string; threadId: string }[] }>(`messages?q=${q}&maxResults=10`);
  return [...new Set((r.messages ?? []).map((m) => m.threadId))];
}

export const addrOf = (s: string) => (s.match(/<([^>]+)>/)?.[1] ?? s).trim().toLowerCase();
