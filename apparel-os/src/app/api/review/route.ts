import { route, body, actorOf } from "@/lib/api";
import { HttpError, currentUser, canEdit } from "@/lib/auth";
import { checkToken, touchToken } from "@/lib/tokens";
import { db } from "@/lib/db";
import type { Design } from "@/lib/types";
import { designDetail, designCards } from "@/lib/views";
import { approveDesign, rejectDesign, requestRevision } from "@/lib/services/designs";

// Review API used by the mobile swipe queue and by tokenised approval links.
// Access = signed-in editor/owner, OR a valid, unexpired, unrevoked token (design- or queue-scoped).
async function access(t: string | null | undefined, designId?: string) {
  if (t) {
    const c = await checkToken(t, designId);
    if (!c.ok) throw new HttpError(403, { expired: "This review link has expired", revoked: "This review link was revoked", scope: "This link is for a different design", invalid: "Invalid review link", missing: "Missing review link" }[c.reason]);
    return { via: "token" as const, token: c.token, actor: `Link reviewer (${c.token.id.slice(-6)})`, isOwner: false };
  }
  const u = await currentUser();
  if (!u) throw new HttpError(401, "Sign in required");
  if (!canEdit(u)) throw new HttpError(403, "Requires editor role");
  return { via: "session" as const, token: undefined, actor: actorOf(u), isOwner: u.role === "owner" };
}

export const GET = route(async (req) => {
  const sp = req.nextUrl.searchParams;
  const designId = sp.get("design") ?? undefined;
  const a = await access(sp.get("t"), designId);
  if (designId) {
    const d = await designDetail(designId);
    if (!d) throw new HttpError(404, "Design not found");
    return { mode: a.via, scope: a.token?.scope ?? "session", expiresAt: a.token?.expiresAt, ...d, approvals: a.via === "token" ? [] : d.approvals };
  }
  if (a.token?.scope === "design") {
    const d = await db.get<Design>("designs", a.token.designId!);
    return { mode: a.via, scope: "design", expiresAt: a.token.expiresAt, queue: d ? await designCards([d]) : [] };
  }
  const queue = (await db.list<Design>("designs")).filter((d) => d.status === "pending_approval").sort((x, y) => x.createdAt.localeCompare(y.createdAt)).slice(0, 60);
  return { mode: a.via, scope: a.token?.scope ?? "session", expiresAt: a.token?.expiresAt, queue: await designCards(queue) };
});

export const POST = route(async (req) => {
  const b = await body<{ t?: string; designId: string; versionId?: string; decision: "approve" | "reject" | "revise"; note?: string; confirm?: boolean }>(req);
  const a = await access(b.t, b.designId);
  if (!b.confirm && b.decision !== "revise") throw new HttpError(400, "Explicit confirmation is required");
  if (a.token) await touchToken(a.token);
  if (b.decision === "approve") {
    if (!b.versionId) throw new HttpError(400, "versionId required");
    return approveDesign({ designId: b.designId, versionId: b.versionId, actor: a.actor, via: a.via, tokenId: a.token?.id, note: b.note, isOwner: a.isOwner });
  }
  if (b.decision === "reject") return rejectDesign({ designId: b.designId, actor: a.actor, via: a.via, tokenId: a.token?.id, note: b.note });
  if (!b.note?.trim()) throw new HttpError(400, "Describe the revision");
  return requestRevision(b.designId, b.note.trim(), a.actor, a.via, a.token?.id);
});
