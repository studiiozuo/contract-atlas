import { route, actorOf } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { importArtworkVersion } from "@/lib/services/designs";

const MAX = 60 * 1024 * 1024;
const OK = ["image/png", "image/jpeg", "image/webp"];

/** Import externally produced artwork (Higgsfield, an illustrator…) as a new version that goes through QC + approval. */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const u = await requireRole("editor");
  const form = await req.formData();
  const source = String(form.get("source") ?? "upload").slice(0, 40);
  const text = String(form.get("text") ?? "");
  const file = form.get("file");
  const url = String(form.get("url") ?? "");
  let bytes: Uint8Array;
  let mime: string;
  if (file instanceof File && file.size) {
    if (file.size > MAX) throw new HttpError(400, "File too large (60 MB max)");
    bytes = new Uint8Array(await file.arrayBuffer());
    mime = file.type;
  } else if (url) {
    const u2 = new URL(url);
    if (u2.protocol !== "https:") throw new HttpError(400, "Only https URLs are accepted");
    if (/^(localhost|127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|169\.254\.|0\.|\[)/.test(u2.hostname)) throw new HttpError(400, "Private addresses are not allowed");
    const r = await fetch(u2, { redirect: "follow", signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new HttpError(400, `Download failed (${r.status})`);
    mime = (r.headers.get("content-type") ?? "").split(";")[0];
    bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.byteLength > MAX) throw new HttpError(400, "File too large");
  } else throw new HttpError(400, "Provide a file or an https URL");
  if (!OK.includes(mime)) throw new HttpError(400, `Unsupported type ${mime || "unknown"} — PNG (or JPEG/WebP with the imaging service)`);
  return importArtworkVersion({ designId: id, bytes, mime, source, text, actor: actorOf(u) });
});
