import { z } from "zod";
import { db } from "@/lib/db";
import { body, handle, ok } from "@/lib/api";
import { getSamFeed, readFeed } from "@/lib/sources/feed";
import { normalizeSamNotice } from "@/lib/sources/sam";
import type { Opportunity } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Req = z.discriminatedUnion("action", [z.object({ action: z.literal("refresh") }), z.object({ action: z.literal("track"), noticeId: z.string().min(1) })]);

export async function POST(req: Request) {
  return handle(async () => {
    const b = await body(req, Req);
    if (b.action === "refresh") {
      const f = await getSamFeed({ force: true });
      return ok({ fetchedAt: f.fetchedAt, count: f.notices.length, days: f.days?.length ?? 0, error: f.error });
    }
    // Track: copy one notice from the feed into the opportunity database so it is scored and can enter the pipeline.
    const feed = await readFeed();
    const n = feed.notices.find((x) => x.noticeId === b.noticeId);
    if (!n) throw new Error("That notice is no longer in the feed; refresh and try again.");
    const opp = normalizeSamNotice(n, "live-feed");
    const existing = await db.get<Opportunity>("opportunities", opp.id);
    if (!existing) await db.upsert("opportunities", { ...opp, pipelineStage: "Discovered", pipelineEnteredAt: opp.discoveredAt });
    return ok({ id: opp.id, created: !existing });
  });
}
