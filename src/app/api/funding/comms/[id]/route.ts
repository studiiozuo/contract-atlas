import { z } from "zod";
import { body, fail, ok } from "@/lib/api";
import { guarded } from "@/lib/funding/http";
import { audit, getComm, saveComm } from "@/lib/funding/repo";
import { approveAndSend, markSentManually } from "@/lib/funding/service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Action = z.discriminatedUnion("action", [
  // "approve" is the founder's explicit approval; with Gmail connected it also sends.
  z.object({ action: z.literal("approve"), subject: z.string().max(300).optional(), body: z.string().min(1).max(10000).optional(), to: z.string().max(200).optional() }),
  z.object({ action: z.literal("save"), subject: z.string().max(300).optional(), body: z.string().min(1).max(10000).optional(), to: z.string().max(200).optional() }),
  z.object({ action: z.literal("markSent") }),
  z.object({ action: z.literal("cancel") }),
]);

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    const id = (await params).id;
    const c = await getComm(id);
    if (!c) return fail("Message not found", 404);
    const b = await body(req, Action);
    if (b.action === "approve") return ok({ comm: await approveAndSend(id, "founder", { subject: b.subject, body: b.body, to: b.to }) });
    if (b.action === "markSent") return ok({ comm: await markSentManually(id, "founder") });
    if (c.status !== "draft" && c.status !== "approved" && c.status !== "failed") return fail(`Message is ${c.status}`, 409);
    if (b.action === "cancel") {
      await saveComm({ ...c, status: "cancelled" });
      await audit("founder", "outreach.cancel", "communication", id);
    } else {
      await saveComm({ ...c, subject: b.subject ?? c.subject, body: b.body ?? c.body, to: b.to?.trim() || c.to, status: "draft" });
    }
    return ok({ comm: await getComm(id) });
  });
}
