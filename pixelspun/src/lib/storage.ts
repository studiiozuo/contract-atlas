import "server-only";
// Media storage. The web app and the video service share MEDIA_ROOT (a Docker volume in
// production). Keys are always "org/<orgId>/..." so one org can never address another's files.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

export function mediaRoot() {
  return path.resolve(process.env.MEDIA_ROOT ?? path.join(process.cwd(), ".media"));
}
export function orgKey(orgId: string, ...parts: string[]) {
  for (const p of parts) if (!/^[A-Za-z0-9._-]+$/.test(p) || p.includes("..")) throw new Error(`bad key part ${p}`);
  return ["org", orgId, ...parts].join("/");
}
export function assertOrgKey(orgId: string, key: string) {
  if (!key.startsWith(`org/${orgId}/`) || key.includes("..") || key.includes("\\")) throw new Error("forbidden key");
}
export function absPath(key: string) {
  const p = path.resolve(mediaRoot(), key);
  if (!p.startsWith(mediaRoot() + path.sep)) throw new Error("key escapes media root");
  return p;
}

/** Stream a web ReadableStream to disk with a size limit; returns bytes + sha256. */
export async function writeStream(key: string, body: ReadableStream<Uint8Array>, maxBytes: number) {
  const dest = absPath(key);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  const hash = createHash("sha256");
  let bytes = 0;
  const meter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      bytes += chunk.length;
      if (bytes > maxBytes) return cb(new Error(`upload exceeds ${Math.round(maxBytes / 1e6)} MB limit`));
      hash.update(chunk);
      cb(null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(body as never), meter, createWriteStream(dest + ".part"));
    await fs.rename(dest + ".part", dest);
  } catch (e) {
    await fs.rm(dest + ".part", { force: true });
    throw e;
  }
  return { bytes, sha256: hash.digest("hex") };
}
export async function writeText(key: string, text: string) {
  const dest = absPath(key);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, text);
}
export async function stat(key: string) {
  try {
    return await fs.stat(absPath(key));
  } catch {
    return null;
  }
}
export function readStream(key: string, range?: { start: number; end: number }) {
  return createReadStream(absPath(key), range);
}
export async function orgUsageBytes(orgId: string) {
  let total = 0;
  async function walk(dir: string) {
    let entries: import("node:fs").Dirent[] = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) await walk(p);
      else total += (await fs.stat(p)).size;
    }
  }
  await walk(path.join(mediaRoot(), "org", orgId));
  return total;
}
