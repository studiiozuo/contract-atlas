import { beforeEach, describe, expect, it } from "vitest";
import { prisma, SendWindow } from "@sp/db";
import { sentToday } from "../src/queue.js";
import { sendOne } from "../src/send.js";
import { describeWindow, inWindow, nextOpening, parseWindow, startOfDayIn } from "../src/window.js";
import { runWorker } from "../src/worker.js";
import { fakeMailer, lead, MAIL, resetDb } from "./helpers.js";

beforeEach(() => resetDb());

// New York, weekdays 09:00–17:00. 2026-03-06 is a Friday; New York is UTC-5 that day.
const NY = { enabled: true, days: [1, 2, 3, 4, 5], start: "09:00", end: "17:00", timeZone: "America/New_York" };
const at = (iso: string) => new Date(iso);

describe("send window", () => {
  it("is open only on the chosen days between start and end, in its own time zone", () => {
    const w = parseWindow(NY);
    expect(inWindow(w, at("2026-03-06T14:00:00Z"))).toBe(true); // Fri 09:00 NY
    expect(inWindow(w, at("2026-03-06T13:59:00Z"))).toBe(false); // Fri 08:59
    expect(inWindow(w, at("2026-03-06T21:59:00Z"))).toBe(true); // Fri 16:59
    expect(inWindow(w, at("2026-03-06T22:00:00Z"))).toBe(false); // Fri 17:00, end is exclusive
    expect(inWindow(w, at("2026-03-07T15:00:00Z"))).toBe(false); // Saturday
  });

  it("finds the next opening to the minute, across a weekend and a DST change", () => {
    const w = parseWindow(NY);
    // Friday evening → Monday 09:00. Clocks go forward on Sunday 2026-03-08, so Monday is UTC-4.
    expect(nextOpening(w, at("2026-03-06T23:30:00Z")).toISOString()).toBe("2026-03-09T13:00:00.000Z");
    // Early on a weekday → 09:00 the same day.
    expect(nextOpening(w, at("2026-03-10T10:17:42Z")).toISOString()).toBe("2026-03-10T13:00:00.000Z");
    // Already open → now.
    const open = at("2026-03-10T15:00:00Z");
    expect(nextOpening(w, open)).toBe(open);
  });

  it("is off when unset, disabled or invalid", () => {
    expect(parseWindow(null)).toBeNull();
    expect(parseWindow({ ...NY, enabled: false })).toBeNull();
    expect(parseWindow({ ...NY, timeZone: "Mars/Olympus" })).toBeNull();
    expect(inWindow(null, at("2026-03-07T03:00:00Z"))).toBe(true);
    expect(describeWindow(null)).toBe("Any time");
    expect(describeWindow(parseWindow(NY))).toBe("Mon–Fri 09:00–17:00 (America/New_York)");
  });

  it("validates settings input", () => {
    expect(SendWindow.safeParse({ ...NY, start: "17:00", end: "09:00" }).success).toBe(false);
    expect(SendWindow.safeParse({ ...NY, days: [] }).success).toBe(false);
    expect(SendWindow.safeParse({ ...NY, start: "9am" }).success).toBe(false);
    expect(SendWindow.safeParse({ ...NY, enabled: false, days: [] }).success).toBe(true);
  });

  it("counts the daily cap from midnight in the window's time zone", async () => {
    expect(startOfDayIn(at("2026-03-06T03:00:00Z"), "America/New_York").toISOString()).toBe("2026-03-05T05:00:00.000Z");
    await prisma.settings.update({ where: { id: "default" }, data: { sendWindow: NY } });
    const { msgs } = await lead();
    // Sent at 23:00 NY on Thursday: "today" on Thursday in New York, but already Friday in UTC.
    await prisma.message.update({ where: { id: msgs.initial }, data: { status: "sent", sentAt: at("2026-03-06T04:00:00Z") } });
    expect(await sentToday(prisma, at("2026-03-06T04:30:00Z"))).toBe(1); // still Thursday in NY
    expect(await sentToday(prisma, at("2026-03-06T14:00:00Z"))).toBe(0); // Friday in NY
  });

  it("never sends outside the window", async () => {
    await prisma.settings.update({ where: { id: "default" }, data: { sendWindow: NY } });
    const { msgs } = await lead();
    const mailer = fakeMailer();
    const r = await sendOne({ prisma, mailer, mail: MAIL, now: () => at("2026-03-07T15:00:00Z") }, msgs.initial);
    expect(r).toMatchObject({ status: "skipped", reason: expect.stringMatching(/Outside send hours/) });
    expect(mailer.sent).toHaveLength(0);
    expect((await sendOne({ prisma, mailer, mail: MAIL, now: () => at("2026-03-06T15:00:00Z") }, msgs.initial)).status).toBe("sent");
  });

  it("the worker waits for the window to open, then sends", async () => {
    await prisma.settings.update({ where: { id: "default" }, data: { sendWindow: NY } });
    await lead();
    const mailer = fakeMailer();
    let t = at("2026-03-06T23:30:00Z").getTime(); // Friday evening
    const sentAt: string[] = [];
    const orig = mailer.sendMail.bind(mailer);
    mailer.sendMail = async (m) => { sentAt.push(new Date(t).toISOString()); return orig(m); };
    const lines: string[] = [];
    const controller = new AbortController();
    await runWorker({
      prisma, mail: MAIL, mailer, inbox: null, now: () => new Date(t), random: () => 0, tickMs: 60_000, pid: 999_990, log: (l) => lines.push(l),
      sleep: async (ms) => { t += ms; if (sentAt.length) controller.abort(); }, signal: controller.signal,
    });
    expect(sentAt).toEqual(["2026-03-09T13:00:00.000Z"]); // Monday 09:00 New York
    expect(lines.filter((l) => /Outside send hours/.test(l))).toHaveLength(1);
  });
});
