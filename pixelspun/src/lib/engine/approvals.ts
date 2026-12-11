import "server-only";
// Signed approval records: HMAC over the exact payload hash + decision + decider + time.
// Any later change to the approved payload (e.g. a re-render) invalidates the signature.
import { hmac, safeEqual, sha256, stableJson } from "../crypto";
import type { ApprovalRequest } from "../db/types";

export function payloadHash(payload: unknown) {
  return sha256(stableJson(payload));
}
function material(a: Pick<ApprovalRequest, "id" | "kind" | "subject_id" | "payload_hash">, decision: string, userId: string, at: string) {
  return [a.id, a.kind, a.subject_id, a.payload_hash, decision, userId, at].join("|");
}
export function signDecision(a: Pick<ApprovalRequest, "id" | "kind" | "subject_id" | "payload_hash">, decision: string, userId: string, at: string) {
  return hmac(material(a, decision, userId, at));
}
export function verifyApproval(a: ApprovalRequest, currentPayload?: unknown): boolean {
  if (a.status !== "approved" || !a.signature || !a.decided_by || !a.decided_at) return false;
  if (currentPayload !== undefined && payloadHash(currentPayload) !== a.payload_hash) return false;
  return safeEqual(a.signature, signDecision(a, "approved", a.decided_by, a.decided_at));
}
