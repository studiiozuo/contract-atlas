import type { PrismaClient } from "@sp/db";
import type { MailConfig } from "./config.js";
import { checkInbox, type InboxSource } from "./inbox.js";
import { planQueue, sentToday } from "./queue.js";
import { describeWindow, nextOpening, parseWindow } from "./window.js";
import { identityProblems } from "./render.js";
import { FatalSendError, identityFor, sendOne, type Mailer } from "./send.js";

export const HEARTBEAT_STALE_MS = 90_000;
/** No sending while the last successful inbox read is older than this. */
export const INBOX_STALE_MS = 60 * 60_000;

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Is a worker running right now? Judged by a fresh heartbeat from a live process. */
export async function workerStatus(prisma: PrismaClient, now = new Date()) {
  const s = await prisma.senderState.findUnique({ where: { id: "default" } });
  const running = !!(s?.pid && s.heartbeatAt && now.getTime() - s.heartbeatAt.getTime() < HEARTBEAT_STALE_MS && alive(s.pid));
  return { running, state: s };
}

/** Everything that must be true before real mail can go out. */
export async function readiness(prisma: PrismaClient, mail: MailConfig): Promise<string[]> {
  const out = [...mail.problems];
  if (!mail.transport && !out.some((p) => /SMTP|Gmail|MAIL_TRANSPORT/.test(p))) out.push("No mail transport configured");
  if (!mail.inbox && !out.some((p) => /IMAP|Gmail/.test(p))) out.push("No inbox configured for replies and unsubscribes");
  out.push(...identityProblems(await identityFor(prisma)));
  return [...new Set(out)];
}

export type WorkerOpts = {
  prisma: PrismaClient;
  mail: MailConfig;
  mailer: Mailer;
  inbox: InboxSource | null;
  log?: (line: string) => void;
  signal?: AbortSignal;
  once?: boolean;
  tickMs?: number;
  inboxEveryMs?: number;
  now?: () => Date;
  random?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  pid?: number;
};

const defaultSleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
  });

export async function runWorker(o: WorkerOpts): Promise<{ sent: number; stoppedBecause: string }> {
  const { prisma } = o;
  const log = o.log ?? (() => {});
  const now = o.now ?? (() => new Date());
  const random = o.random ?? Math.random;
  const sleep = o.sleep ?? defaultSleep;
  const pid = o.pid ?? process.pid;
  const tickMs = o.tickMs ?? 15_000;
  const inboxEveryMs = o.inboxEveryMs ?? 5 * 60_000;

  const problems = await readiness(prisma, o.mail);
  if (problems.length) throw new Error(`Not ready to send:\n- ${problems.join("\n- ")}`);

  // Take the lock.
  const { running, state } = await workerStatus(prisma, now());
  if (running && state?.pid !== pid) throw new Error(`The sender is already running (pid ${state?.pid})`);
  await prisma.senderState.upsert({
    where: { id: "default" },
    update: { pid, startedAt: now(), heartbeatAt: now(), stoppedAt: null, lastError: null },
    create: { id: "default", pid, startedAt: now(), heartbeatAt: now() },
  });

  let sent = 0;
  let stoppedBecause = "stopped";
  let capLogged = "";
  let windowLogged = 0;
  let pausedLogged = false;
  try {
    for (;;) {
      if (o.signal?.aborted) break;
      const t = now();
      const st = await prisma.senderState.update({ where: { id: "default" }, data: { heartbeatAt: t } });
      if (st.pid !== pid) { stoppedBecause = "another worker took over"; break; }

      if (o.inbox && (!st.lastInboxCheckAt || t.getTime() - st.lastInboxCheckAt.getTime() >= inboxEveryMs || o.once)) {
        try {
          await checkInbox(prisma, o.inbox, log);
        } catch (e) {
          const msg = `Inbox check failed: ${e instanceof Error ? e.message : e}`;
          log(msg);
          await prisma.senderState.update({ where: { id: "default" }, data: { lastError: msg } });
        }
      }

      const settings = await prisma.settings.findUniqueOrThrow({ where: { id: "default" } });
      const spacing = settings.sendSpacingSec as { min?: number; max?: number };
      const min = Math.max(10, spacing.min ?? 90), max = Math.max(min, spacing.max ?? 420);

      // Opt-outs arrive by email. If the inbox can't be read, stop sending until it can.
      const fresh = await prisma.senderState.findUniqueOrThrow({ where: { id: "default" } });
      const inboxStale = !!o.inbox && (!fresh.lastInboxCheckAt || t.getTime() - fresh.lastInboxCheckAt.getTime() > INBOX_STALE_MS);
      if (inboxStale) {
        if (pausedLogged !== true) { log("Sending paused: the inbox hasn't been read successfully in the last hour, so unsubscribes might be missed."); pausedLogged = true; }
      } else if (!st.nextSendAt || st.nextSendAt <= t) {
        pausedLogged = false;
        const today = await sentToday(prisma, t);
        const win = parseWindow(settings.sendWindow);
        const opens = nextOpening(win, t);
        if (opens > t) {
          // Outside send hours: say when they open, once per closed period.
          if (windowLogged !== opens.getTime()) {
            log(`Outside send hours (${describeWindow(win)}); next window opens ${opens.toISOString()}.`);
            windowLogged = opens.getTime();
            await prisma.senderState.update({ where: { id: "default" }, data: { nextSendAt: opens } });
          }
        } else if (today >= settings.dailySendCap) {
          const key = t.toDateString();
          if (capLogged !== key) { log(`Daily cap of ${settings.dailySendCap} reached; waiting for tomorrow.`); capLogged = key; }
        } else {
          const next = (await planQueue(prisma, t)).find((i) => i.state === "ready");
          if (next) {
            try {
              const r = await sendOne({ prisma, mailer: o.mailer, mail: o.mail, now }, next.id);
              log(`${next.companyName} (${next.type}): ${r.status}${"error" in r ? ` – ${r.error}` : "reason" in r ? ` – ${r.reason}` : ""}`);
              if (r.status !== "skipped") {
                if (r.status === "sent") sent++;
                // Random gap before the next send, so mail doesn't go out in bursts.
                const gap = Math.round((min + random() * (max - min)) * 1000);
                await prisma.senderState.update({ where: { id: "default" }, data: { lastSendAt: t, nextSendAt: new Date(t.getTime() + gap) } });
              }
            } catch (e) {
              if (e instanceof FatalSendError) {
                stoppedBecause = e.message;
                await prisma.senderState.update({ where: { id: "default" }, data: { lastError: e.message } });
                log(e.message);
                break;
              }
              throw e;
            }
          }
        }
      }
      if (o.once) { stoppedBecause = "done"; break; }
      await sleep(tickMs, o.signal);
    }
  } finally {
    await prisma.senderState.updateMany({ where: { id: "default", pid }, data: { pid: null, stoppedAt: now() } });
  }
  return { sent, stoppedBecause };
}
