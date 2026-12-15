import { after } from "next/server";
import { z } from "zod";
import { body, handle, ok } from "@/lib/api";
import { db, newId, nowIso } from "@/lib/db";
import { parseCampaign } from "@/lib/engine/campaign-parser";
import { aiConfigured, structured } from "@/lib/integrations/claude";
import { drainQueue, enqueue } from "@/lib/agents/runner";
import { activity } from "@/lib/services";
import { INDUSTRIES, type Campaign } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Create = z.object({ prompt: z.string().trim().min(8).max(600), run: z.boolean().default(true) });
const Parsed = z.object({
  count: z.number().int(), industries: z.array(z.string()), locations: z.array(z.string()), keywords: z.array(z.string()),
  requireFunding: z.boolean(), lacking: z.array(z.string()), queries: z.array(z.string()).max(8),
});

export async function GET() {
  return handle(async () => ok((await db.list<Campaign>("campaigns")).sort((a, b) => b.createdAt.localeCompare(a.createdAt))));
}

/** Natural-language command → structured research job, saved and (optionally) queued. */
export async function POST(req: Request) {
  return handle(async () => {
    const { prompt, run } = await body(req, Create);
    let parsed = parseCampaign(prompt);
    let parsedBy: Campaign["parsedBy"] = "rules";
    if (aiConfigured()) {
      try {
        const { data } = await structured({
          agentId: "discovery",
          system: `Turn an animation studio's lead-generation request into a structured web-search job. industries must come from: ${INDUSTRIES.join(", ")}. queries: up to 8 web search queries that would surface the companies' own websites (not listicles). Keep count as requested (max 200).`,
          prompt: `Request: ${prompt}`,
          schema: Parsed,
        });
        parsed = { ...data, count: Math.max(1, Math.min(200, data.count)) };
        parsedBy = "ai";
      } catch {
        /* rule-based parse stands */
      }
    }
    const c: Campaign = { id: newId("cp_"), prompt, parsed, parsedBy, status: run ? "queued" : "draft", discovered: 0, duplicates: 0, costUsd: 0, companyIds: [], createdAt: nowIso() };
    await db.upsert("campaigns", c);
    await activity("discovery", `Campaign created: "${prompt.slice(0, 80)}"`);
    if (run) {
      await enqueue("discovery", "discover", { campaignId: c.id });
      after(async () => {
        await drainQueue(2, 280_000);
      });
    }
    return ok(c, 201);
  });
}
