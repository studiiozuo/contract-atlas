import "server-only";
// When the founder has the dashboard open, use that traffic as an extra scheduler tick (best-effort,
// at most every 5 minutes). Durable scheduling is still the cron endpoint; jobs live in the database.
import { after } from "next/server";
import { db } from "../db";
import { drainQueue, scheduleDue } from "../agents/runner";

const g = globalThis as unknown as { __fundingBeat?: number };

export function heartbeat() {
  const last = g.__fundingBeat ?? 0;
  if (Date.now() - last < 5 * 60_000) return;
  g.__fundingBeat = Date.now();
  after(async () => {
    try {
      const marker = await db.get<{ id: string; at: string }>("settings", "funding_heartbeat");
      if (marker && Date.now() - new Date(marker.at).getTime() < 5 * 60_000) return;
      await db.upsert("settings", { id: "funding_heartbeat", at: new Date().toISOString() });
      await scheduleDue(new Date(), 60);
      await drainQueue(4, 240_000);
    } catch (e) {
      console.error("[funding heartbeat]", e);
    }
  });
}

/** Process queued jobs right after a response (used when the founder triggers an agent). */
export function kick(max = 3) {
  after(async () => {
    try {
      await drainQueue(max, 280_000);
    } catch (e) {
      console.error("[funding kick]", e);
    }
  });
}
