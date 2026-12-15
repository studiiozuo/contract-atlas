// Reads new mail from the sending inbox over IMAP and hands each message to processInbound.
// Only INBOX is read, only from where the last check stopped; nothing is deleted or moved.
import { ImapFlow } from "imapflow";
import type { PrismaClient } from "@sp/db";
import type { InboxConfig } from "./config.js";
import { processInbound, type InboundResult } from "./inbound.js";

async function gmailAccessToken(c: Extract<InboxConfig, { kind: "gmail" }>): Promise<string> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, refresh_token: c.refreshToken, grant_type: "refresh_token" }),
  });
  const j = (await res.json()) as { access_token?: string; error?: string };
  if (!res.ok || !j.access_token) throw new Error(`Gmail token refresh failed: ${j.error ?? res.status}`);
  return j.access_token;
}

/** A source of raw messages; the IMAP one in production, a list in tests. */
export type InboxSource = {
  /** Messages with UID above `afterUid` (or received since `since` on a first run), plus the mailbox's UID state. */
  fetch(opts: { afterUid: number | null; uidValidity: string | null; since: Date }): Promise<{
    uidValidity: string;
    messages: { uid: number; source: Buffer }[];
    maxUid: number;
  }>;
};

export function imapSource(cfg: InboxConfig): InboxSource {
  return {
    async fetch({ afterUid, uidValidity, since }) {
      const auth = cfg.kind === "gmail" ? { user: cfg.user, accessToken: await gmailAccessToken(cfg) } : { user: cfg.user, pass: cfg.pass };
      const client = new ImapFlow({
        host: cfg.kind === "gmail" ? "imap.gmail.com" : cfg.host,
        port: cfg.kind === "gmail" ? 993 : cfg.port,
        secure: cfg.kind === "gmail" ? true : cfg.secure,
        auth,
        logger: false,
      });
      await client.connect();
      const lock = await client.getMailboxLock("INBOX", { readOnly: true });
      try {
        const box = client.mailbox;
        if (!box) throw new Error("Could not open INBOX");
        const validity = String(box.uidValidity);
        const fresh = afterUid === null || uidValidity !== validity;
        const uids = fresh
          ? ((await client.search({ since }, { uid: true })) || [])
          : ((await client.search({ uid: `${afterUid + 1}:*` }, { uid: true })) || []).filter((u) => u > afterUid);
        const messages: { uid: number; source: Buffer }[] = [];
        if (uids.length) {
          for await (const m of client.fetch(uids, { uid: true, source: true }, { uid: true })) {
            if (m.source) messages.push({ uid: m.uid, source: m.source });
          }
        }
        const maxUid = Math.max(fresh ? 0 : afterUid!, (box.uidNext ?? 1) - 1, ...messages.map((m) => m.uid));
        return { uidValidity: validity, messages, maxUid };
      } finally {
        lock.release();
        await client.logout().catch(() => undefined);
      }
    },
  };
}

/** Process new inbox mail. Returns what was found. */
export async function checkInbox(prisma: PrismaClient, source: InboxSource, log: (s: string) => void = () => {}) {
  const state = await prisma.senderState.upsert({ where: { id: "default" }, update: {}, create: { id: "default" } });
  const firstSent = await prisma.message.findFirst({ where: { sentAt: { not: null } }, orderBy: { sentAt: "asc" }, select: { sentAt: true } });
  const since = new Date((firstSent?.sentAt ?? new Date()).getTime() - 86_400_000);

  const r = await source.fetch({ afterUid: state.inboxLastUid, uidValidity: state.inboxUidValidity, since });
  const results: InboundResult[] = [];
  for (const m of r.messages.sort((a, b) => a.uid - b.uid)) {
    try {
      const res = await processInbound(prisma, m.source);
      results.push(res);
      if (res.kind !== "ignored") log(`inbox: ${res.kind}: ${res.detail}`);
    } catch (e) {
      log(`inbox: could not process message uid ${m.uid}: ${e instanceof Error ? e.message : e}`);
    }
  }
  await prisma.senderState.update({
    where: { id: "default" },
    data: { inboxUidValidity: r.uidValidity, inboxLastUid: r.maxUid, lastInboxCheckAt: new Date() },
  });
  return results;
}
