import { route, actorOf } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db, now } from "@/lib/db";
import type { Design, DesignVersion, Product } from "@/lib/types";
import { putAsset } from "@/lib/storage";
import { pngInfo } from "@/lib/png";
import { audit, emit } from "@/lib/services/events";

const MAX = 60 * 1024 * 1024;
const OK = ["image/png", "image/jpeg", "image/webp", "video/mp4", "video/webm"];

/**
 * Assisted import of lifestyle images / product videos (e.g. generated in Higgsfield via its MCP or web app,
 * or real product photos). Accepts a file upload or a public HTTPS URL. Approved versions stay locked: imports
 * for an approved design are attached to the product's image set, never to the locked artwork version.
 */
export const POST = route(async (req) => {
  const u = await requireRole("editor");
  const form = await req.formData();
  const designId = String(form.get("designId") ?? "");
  const source = String(form.get("source") ?? "upload").slice(0, 40);
  const d = await db.get<Design>("designs", designId);
  if (!d?.currentVersionId) throw new HttpError(404, "Design not found");
  let bytes: Uint8Array;
  let mime: string;
  let label = String(form.get("label") ?? "");
  const file = form.get("file");
  const url = String(form.get("url") ?? "");
  if (file instanceof File && file.size) {
    if (file.size > MAX) throw new HttpError(400, "File too large (60 MB max)");
    bytes = new Uint8Array(await file.arrayBuffer());
    mime = file.type;
    label ||= file.name;
  } else if (url) {
    const u2 = new URL(url);
    if (u2.protocol !== "https:") throw new HttpError(400, "Only https URLs are accepted");
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(u2.hostname)) throw new HttpError(400, "Private addresses are not allowed");
    const r = await fetch(u2, { redirect: "follow", signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new HttpError(400, `Download failed (${r.status})`);
    mime = (r.headers.get("content-type") ?? "").split(";")[0];
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.byteLength > MAX) throw new HttpError(400, "File too large");
    bytes = buf;
    label ||= u2.pathname.split("/").pop() ?? "import";
  } else throw new HttpError(400, "Provide a file or an https URL");
  if (!OK.includes(mime)) throw new HttpError(400, `Unsupported type ${mime || "unknown"} — PNG, JPEG, WebP, MP4 or WebM`);
  const isVideo = mime.startsWith("video/");
  const info = mime === "image/png" ? pngInfo(bytes) : null;
  const asset = await putAsset(bytes, { kind: isVideo ? "video" : "import", label, mime, width: info?.width, height: info?.height, dpi: info?.dpi, designId, versionId: d.currentVersionId, source });
  const v = (await db.get<DesignVersion>("design_versions", d.currentVersionId))!;
  if (!v.locked) {
    const m = { ...v.mockups };
    if (isVideo) m.videos = [...(m.videos ?? []), asset.id];
    else m.lifestyle = [...(m.lifestyle ?? []), asset.id];
    await db.upsert("design_versions", { ...v, mockups: m });
  } else if (d.productId && !isVideo) {
    const p = await db.get<Product>("products", d.productId);
    if (p) await db.upsert("products", { ...p, imageAssetIds: [...p.imageAssetIds, asset.id], updatedAt: now() });
  }
  await audit(actorOf(u), "asset.imported", { kind: "design", id: designId }, `${label} (${source})`);
  await emit({ agentId: "mockup_studio", type: "asset.imported", level: "success", message: `${isVideo ? "Video" : "Lifestyle image"} imported for "${d.name}" from ${source}`, entity: { kind: "design", id: designId }, href: `/designs/${designId}/preview` });
  return { assetId: asset.id, attachedTo: v.locked ? (d.productId ? "product" : "asset library") : "version" };
});
