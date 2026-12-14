import { route, body, actorOf } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { issueToken, revokeToken } from "@/lib/tokens";
import { db } from "@/lib/db";
import type { ApprovalToken } from "@/lib/types";
import { getSettings } from "@/lib/services/settings";
import { appOrigin } from "@/lib/services/commerce";
import { audit } from "@/lib/services/events";

export const GET = route(async () => {
  await requireRole("owner");
  const toks = (await db.list<ApprovalToken>("approval_tokens")).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50);
  return { tokens: toks.map(({ tokenHash: _h, ...t }) => ({ ...t, active: !t.revokedAt && new Date(t.expiresAt).getTime() > Date.now() })) };
});
/** Issue a queue-scoped mobile review link (owner only), or revoke any link. */
export const POST = route(async (req) => {
  const u = await requireRole("owner");
  const b = await body<{ action: "issue" | "revoke"; id?: string; hours?: number }>(req);
  if (b.action === "revoke" && b.id) {
    await revokeToken(b.id);
    await audit(actorOf(u), "approval_link.revoked", undefined, b.id);
    return { ok: true };
  }
  const s = await getSettings();
  const { secret, token } = await issueToken({ scope: "queue", hours: Math.min(b.hours ?? s.approvalTokenHours, 24 * 14), createdBy: actorOf(u) });
  await audit(actorOf(u), "approval_link.issued", undefined, `queue, expires ${token.expiresAt}`);
  return { url: `${await appOrigin()}/review?t=${encodeURIComponent(secret)}`, expiresAt: token.expiresAt };
});
