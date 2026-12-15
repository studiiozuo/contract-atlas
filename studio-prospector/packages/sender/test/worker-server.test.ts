import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@sp/db";
import { createUnsubscribeServer } from "../src/server.js";
import { signToken } from "../src/unsubscribe.js";
import { runWorker, workerStatus } from "../src/worker.js";
import { fakeMailer, lead, MAIL, resetDb } from "./helpers.js";

beforeEach(() => resetDb());

/** A fake clock that the worker's sleep moves forward. */
function clock(start = new Date()) {
  let t = start.getTime();
  return { now: () => new Date(t), sleep: async (ms: number) => { t += ms; } };
}

describe("runWorker", () => {
  it("sends approved mail one at a time with random gaps, up to the cap", async () => {
    await resetDb({ dailySendCap: 2 });
    await lead(); await lead(); await lead();
    const mailer = fakeMailer();
    const c = clock(new Date(new Date().setHours(9, 0, 0, 0)));
    const sendTimes: number[] = [];
    const orig = mailer.sendMail.bind(mailer);
    mailer.sendMail = async (m) => { sendTimes.push(c.now().getTime()); return orig(m); };
    let ticks = 0;
    const controller = new AbortController();
    const r = await runWorker({
      prisma, mail: MAIL, mailer, inbox: null, now: c.now, random: () => 0.5, tickMs: 15_000, pid: 999_999,
      sleep: async (ms) => { await c.sleep(ms); if (++ticks > 200) controller.abort(); }, signal: controller.signal,
    });
    expect(r.sent).toBe(2); // the cap
    expect(mailer.sent).toHaveLength(2);
    const gap = (sendTimes[1]! - sendTimes[0]!) / 1000;
    expect(gap).toBeGreaterThanOrEqual(90 + 0.5 * 330);
    expect(gap).toBeLessThan(90 + 0.5 * 330 + 16);
    expect(await prisma.message.count({ where: { status: "approved" } })).toBe(7);
    // The lock is released.
    expect((await prisma.senderState.findUniqueOrThrow({ where: { id: "default" } })).pid).toBeNull();
  });

  it("refuses to start with placeholder settings or missing mail config", async () => {
    await prisma.settings.update({ where: { id: "default" }, data: { postalAddress: "123 Example St, City" } });
    await expect(runWorker({ prisma, mail: MAIL, mailer: fakeMailer(), inbox: null, once: true })).rejects.toThrow(/Postal address still holds a placeholder/);
    await resetDb();
    await expect(runWorker({ prisma, mail: { ...MAIL, transport: null, inbox: null, problems: ["SMTP needs SMTP_HOST"] }, mailer: fakeMailer(), inbox: null, once: true }))
      .rejects.toThrow(/SMTP needs/);
  });

  it("refuses to start while another live worker holds the lock", async () => {
    // This test process is alive, so a fresh heartbeat with its pid counts as a running worker.
    await prisma.senderState.create({ data: { id: "default", pid: process.pid, heartbeatAt: new Date() } });
    expect((await workerStatus(prisma)).running).toBe(true);
    await expect(runWorker({ prisma, mail: MAIL, mailer: fakeMailer(), inbox: null, once: true, pid: 999_998 })).rejects.toThrow(/already running/);
  });

  it("checks the inbox and stops cleanly in --once mode", async () => {
    const calls: number[] = [];
    const r = await runWorker({
      prisma, mail: MAIL, mailer: fakeMailer(), once: true, pid: 999_997,
      inbox: { async fetch() { calls.push(1); return { uidValidity: "1", messages: [], maxUid: 0 }; } },
    });
    expect(r.stoppedBecause).toBe("done");
    expect(calls).toHaveLength(1);
  });
});

describe("inbox safety", () => {
  it("doesn't send while the inbox can't be read", async () => {
    await lead();
    const mailer = fakeMailer();
    const lines: string[] = [];
    const r = await runWorker({
      prisma, mail: MAIL, mailer, once: true, pid: 999_996, log: (l) => lines.push(l),
      inbox: { async fetch() { throw new Error("connect ECONNREFUSED"); } },
    });
    expect(r.sent).toBe(0);
    expect(mailer.sent).toHaveLength(0);
    expect(lines.join("\n")).toMatch(/Sending paused/);
    expect((await prisma.senderState.findUniqueOrThrow({ where: { id: "default" } })).lastError).toMatch(/Inbox check failed/);
  });

  it("sends once the inbox has been read", async () => {
    await lead();
    const mailer = fakeMailer();
    const r = await runWorker({
      prisma, mail: MAIL, mailer, once: true, pid: 999_995,
      inbox: { async fetch() { return { uidValidity: "1", messages: [], maxUid: 0 }; } },
    });
    expect(r.sent).toBe(1);
  });
});

describe("unsubscribe server", () => {
  const secret = MAIL.unsubscribeSecret!;
  let base = "";
  let server: ReturnType<typeof createUnsubscribeServer>;
  beforeEach(async () => {
    server = createUnsubscribeServer(prisma, secret);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterEach(() => new Promise<void>((r) => server.close(() => r())));

  it("GET only asks; POST unsubscribes", async () => {
    const l = await lead();
    const url = `${base}/u/${signToken(secret, l.msgs.initial)}`;
    const get = await fetch(url);
    expect(get.status).toBe(200);
    const html = await get.text();
    expect(html).toContain("<form method=\"post\">");
    expect(html).not.toContain(l.contact.email!); // address is masked
    expect(await prisma.suppression.count()).toBe(0);

    const post = await fetch(url, { method: "POST", body: "List-Unsubscribe=One-Click", headers: { "content-type": "application/x-www-form-urlencoded" } });
    expect(post.status).toBe(200);
    expect(await post.text()).toContain("You're unsubscribed");
    expect(await prisma.suppression.findUnique({ where: { value: l.contact.email! } })).toMatchObject({ reason: "unsubscribe" });
    expect(await prisma.message.count({ where: { companyId: l.company.id, status: "approved" } })).toBe(0);
  });

  it("rejects forged tokens and serves nothing else", async () => {
    const l = await lead();
    const forged = signToken("another-secret-xxxxxxxx", l.msgs.initial);
    expect((await fetch(`${base}/u/${forged}`, { method: "POST" })).status).toBe(404);
    expect((await fetch(`${base}/leads`)).status).toBe(404);
    expect(await prisma.suppression.count()).toBe(0);
  });
});
