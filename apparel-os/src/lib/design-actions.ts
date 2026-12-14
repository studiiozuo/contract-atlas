import "server-only";
import { db, now } from "./db";
import type { ChannelListing, Design, User } from "./types";
import { approveDesign, rejectDesign, requestRevision, restoreVersion, retryDesign } from "./services/designs";
import { requestPublish } from "./services/commerce";
import { issueToken, revokeDesignTokens } from "./tokens";
import { getSettings } from "./services/settings";
import { appOrigin } from "./services/commerce";
import { links, absolute } from "./links";
import { audit } from "./services/events";
import { HttpError } from "./auth";

export type DesignAction =
  | { action: "approve"; versionId: string; note?: string; ipOverride?: boolean; confirm: boolean }
  | { action: "reject"; note?: string; confirm: boolean }
  | { action: "revise"; instruction: string }
  | { action: "variations"; count?: number; instruction?: string }
  | { action: "retry" }
  | { action: "restore"; versionId: string }
  | { action: "link"; kind: "approve" | "preview" }
  | { action: "revoke_links" }
  | { action: "collection"; collectionId: string | null }
  | { action: "publish"; activate?: boolean };

/** Single entry point for design actions from the gallery, drawer, preview workspace and batch operations. */
export async function runDesignAction(id: string, a: DesignAction, user: User, actor: string) {
  const isOwner = user.role === "owner";
  switch (a.action) {
    case "approve":
      if (!a.confirm) throw new HttpError(400, "Approval requires explicit confirmation");
      return approveDesign({ designId: id, versionId: a.versionId, actor, via: "session", note: a.note, ipOverride: a.ipOverride, isOwner });
    case "reject":
      if (!a.confirm) throw new HttpError(400, "Rejection requires explicit confirmation");
      return rejectDesign({ designId: id, actor, via: "session", note: a.note });
    case "revise":
      if (!a.instruction?.trim()) throw new HttpError(400, "Describe the revision");
      return requestRevision(id, a.instruction.trim(), actor);
    case "variations":
      return requestRevision(id, `${a.instruction ?? ""} create ${Math.min(Math.max(a.count ?? 3, 1), 6)} variations`.trim(), actor);
    case "retry":
      await retryDesign(id, actor);
      return { ok: true };
    case "restore":
      return restoreVersion(id, a.versionId, actor);
    case "link": {
      // Session-authenticated links are the default; a token is only added for sharing with signed-out devices.
      const s = await getSettings();
      const origin = await appOrigin();
      const { secret, token } = await issueToken({ scope: "design", designId: id, hours: s.approvalTokenHours, createdBy: actor });
      await audit(actor, "approval_link.issued", { kind: "design", id }, `${a.kind}, expires ${token.expiresAt}`);
      const path = a.kind === "approve" ? links.approve(id) : links.preview(id);
      return { url: absolute(origin, `${path}?t=${encodeURIComponent(secret)}`), sessionUrl: absolute(origin, path), expiresAt: token.expiresAt };
    }
    case "revoke_links":
      await revokeDesignTokens(id);
      await audit(actor, "approval_link.revoked", { kind: "design", id });
      return { ok: true };
    case "collection": {
      const d = await db.get<Design>("designs", id);
      if (!d) throw new HttpError(404, "Design not found");
      await db.upsert("designs", { ...d, collectionId: a.collectionId ?? undefined, updatedAt: now() });
      return { ok: true };
    }
    case "publish": {
      const d = await db.get<Design>("designs", id);
      if (!d?.productId) throw new HttpError(400, "Approve the design first — the product record is created after approval");
      const ls = (await db.list<ChannelListing>("channel_listings")).filter((l) => l.productId === d.productId && !["live", "publishing"].includes(l.status));
      if (!ls.length) throw new HttpError(400, "No unpublished listings for this product");
      const results = [];
      for (const l of ls) results.push({ channel: l.channel, ...(await requestPublish(l.id, actor, a.activate ?? true)) });
      return { results };
    }
  }
}
