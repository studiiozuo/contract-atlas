import "server-only";
// Asset storage: local disk (.data/assets) or a private Supabase Storage bucket. Files are always served
// through /api/assets/[id], which requires a session or a short-lived HMAC signature — never public URLs.
import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { DATA_DIR, db, newId, now } from "./db";
import type { Asset } from "./types";
import { signAsset } from "./auth-core";

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? "assets";
const useSupabase = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
const sb = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "video/mp4": "mp4", "application/zip": "zip", "image/svg+xml": "svg" };

export async function putAsset(bytes: Uint8Array, meta: Omit<Asset, "id" | "bytes" | "sha256" | "storagePath" | "createdAt">): Promise<Asset> {
  const id = newId("ast_");
  const storagePath = `${meta.designId ?? "misc"}/${id}.${EXT[meta.mime] ?? "bin"}`;
  if (useSupabase()) {
    const { error } = await sb().storage.from(BUCKET).upload(storagePath, bytes, { contentType: meta.mime, upsert: false });
    if (error) throw new Error(`Storage upload failed: ${error.message}`);
  } else {
    const file = path.join(DATA_DIR, "assets", storagePath);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, bytes);
  }
  const asset: Asset = { ...meta, id, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), storagePath, createdAt: now() };
  await db.upsert("graphic_assets", asset);
  return asset;
}

export async function readAsset(asset: Asset): Promise<Uint8Array> {
  if (useSupabase()) {
    const { data, error } = await sb().storage.from(BUCKET).download(asset.storagePath);
    if (error || !data) throw new Error(`Storage download failed: ${error?.message ?? "missing"}`);
    return new Uint8Array(await data.arrayBuffer());
  }
  return new Uint8Array(await fs.readFile(path.join(DATA_DIR, "assets", asset.storagePath)));
}

export async function getAsset(id: string) {
  return db.get<Asset>("graphic_assets", id);
}

/** Relative signed URL (append to the app origin for absolute links). */
export async function signedAssetPath(id: string, opts: { ttlSec?: number; download?: string } = {}) {
  const { exp, sig } = await signAsset(id, opts.ttlSec ?? 3600 * 6);
  const dl = opts.download ? `&download=${encodeURIComponent(opts.download)}` : "";
  return `/api/assets/${id}?exp=${exp}&sig=${sig}${dl}`;
}
