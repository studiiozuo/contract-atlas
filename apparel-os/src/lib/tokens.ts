import "server-only";
// Secure approval links. A link carries a random 32-byte secret; only its SHA-256 is stored, so a database
// leak does not leak working links. Tokens expire, can be revoked, and are scoped to one design (or to the
// pending-approval queue for the mobile review flow). Opening a link never approves anything.
import { createHash, randomBytes } from "node:crypto";
import { db, newId, now } from "./db";
import type { ApprovalToken } from "./types";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function issueToken(opts: { scope: "design" | "queue"; designId?: string; hours: number; createdBy: string }) {
  const secret = randomBytes(32).toString("base64url");
  const id = newId("tok_");
  const tok: ApprovalToken = {
    id,
    scope: opts.scope,
    designId: opts.designId,
    tokenHash: sha(secret),
    createdAt: now(),
    createdBy: opts.createdBy,
    expiresAt: new Date(Date.now() + opts.hours * 3600_000).toISOString(),
  };
  await db.upsert("approval_tokens", tok);
  return { token: tok, secret: `${id}.${secret}` };
}

export type TokenCheck = { ok: true; token: ApprovalToken } | { ok: false; reason: "missing" | "invalid" | "expired" | "revoked" | "scope" };

export async function checkToken(raw: string | null | undefined, designId?: string): Promise<TokenCheck> {
  if (!raw) return { ok: false, reason: "missing" };
  const [id, secret] = raw.split(".");
  if (!id || !secret) return { ok: false, reason: "invalid" };
  const tok = await db.get<ApprovalToken>("approval_tokens", id);
  if (!tok || tok.tokenHash !== sha(secret)) return { ok: false, reason: "invalid" };
  if (tok.revokedAt) return { ok: false, reason: "revoked" };
  if (new Date(tok.expiresAt).getTime() < Date.now()) return { ok: false, reason: "expired" };
  if (designId && tok.scope === "design" && tok.designId !== designId) return { ok: false, reason: "scope" };
  return { ok: true, token: tok };
}

export async function touchToken(tok: ApprovalToken) {
  await db.upsert("approval_tokens", { ...tok, lastUsedAt: now() });
}
export async function revokeToken(id: string) {
  const tok = await db.get<ApprovalToken>("approval_tokens", id);
  if (tok && !tok.revokedAt) await db.upsert("approval_tokens", { ...tok, revokedAt: now() });
  return tok;
}
export async function revokeDesignTokens(designId: string) {
  for (const t of await db.list<ApprovalToken>("approval_tokens")) if (t.designId === designId && !t.revokedAt) await db.upsert("approval_tokens", { ...t, revokedAt: now() });
}
