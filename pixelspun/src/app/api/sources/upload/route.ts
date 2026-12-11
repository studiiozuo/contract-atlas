import { actorOf, HttpError, route } from "@/lib/http";
import { uploadSource } from "@/lib/pipeline";

// Raw streaming upload: PUT the file bytes; metadata (rights attestation) in the X-Source-Meta header (URI-encoded JSON).
export const PUT = route("operator", async (req, s) => {
  const raw = req.headers.get("x-source-meta");
  if (!raw) throw new HttpError(400, "missing_meta", "X-Source-Meta header required");
  let meta: unknown;
  try {
    meta = JSON.parse(decodeURIComponent(raw));
  } catch {
    throw new HttpError(400, "invalid_meta", "X-Source-Meta must be URI-encoded JSON");
  }
  const len = Number(req.headers.get("content-length") ?? 0) || undefined;
  return { asset: await uploadSource(s.orgId, actorOf(s), meta, req.body, len) };
});
