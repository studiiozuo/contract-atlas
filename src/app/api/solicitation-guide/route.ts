import { NextResponse } from "next/server";
import { z } from "zod";
import { aiConfigured } from "@/lib/ai/claude";
import { runAgent } from "@/lib/agents/runner";
import { getSolicitation, noticeIdFrom, readSolicitation } from "@/lib/sources/solicitation-docs";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const Body = z.object({ notice: z.string().min(10).max(500), action: z.enum(["read", "ai"]) });

/** Read a notice's SAM.gov attachments (action "read"), or have Document Intelligence write the steps (action "ai"). */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Send { notice, action }" }, { status: 400 });
  const noticeId = noticeIdFrom(parsed.data.notice);
  if (!noticeId) return NextResponse.json({ error: "That isn't a SAM.gov notice ID or link. Copy the link of the notice page (sam.gov/opp/…/view)." }, { status: 400 });
  try {
    if (parsed.data.action === "read") {
      const cur = await getSolicitation(noticeId);
      // Re-reading the same files within 10 minutes changes nothing; spare SAM.gov.
      if (cur && Date.now() - new Date(cur.fetchedAt).getTime() < 10 * 60_000) return NextResponse.json({ noticeId, docs: cur.docs.length, cached: true });
      const rec = await readSolicitation(noticeId);
      return NextResponse.json({ noticeId, docs: rec.docs.length });
    }
    if (!aiConfigured()) return NextResponse.json({ error: "No Anthropic API key is configured (ANTHROPIC_API_KEY)." }, { status: 400 });
    const run = await runAgent("document-intel", "bid-instructions", { noticeId });
    if (run.status !== "succeeded") return NextResponse.json({ error: run.error ?? run.log.at(-1)?.message ?? `Run ${run.status}` }, { status: 400 });
    return NextResponse.json({ noticeId, runId: run.id });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
