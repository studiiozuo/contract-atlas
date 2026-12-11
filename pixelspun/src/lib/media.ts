import "server-only";
import { Readable } from "node:stream";
import { HttpError } from "./http";
import { assertOrgKey, readStream, stat } from "./storage";

const TYPES: Record<string, string> = { mp4: "video/mp4", mov: "video/quicktime", m4v: "video/mp4", webm: "video/webm", mkv: "video/x-matroska", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", srt: "text/plain; charset=utf-8", vtt: "text/vtt", txt: "text/plain; charset=utf-8", json: "application/json" };

/** Stream an org-scoped media file with HTTP Range support. */
export async function mediaResponse(req: Request, orgId: string, key: string, downloadName?: string) {
  try {
    assertOrgKey(orgId, key);
  } catch {
    throw new HttpError(403, "forbidden", "Media key outside your organization");
  }
  const st = await stat(key);
  if (!st || !st.isFile()) throw new HttpError(404, "not_found", "Media not found");
  const ext = key.split(".").pop()?.toLowerCase() ?? "";
  const headers = new Headers({ "Content-Type": TYPES[ext] ?? "application/octet-stream", "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" });
  if (downloadName) headers.set("Content-Disposition", `attachment; filename="${downloadName.replace(/"/g, "")}"`);
  const size = st.size;
  const m = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    let end = m[1] && m[2] ? Number(m[2]) : size - 1;
    end = Math.min(end, size - 1);
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    start = Math.max(0, start);
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(Readable.toWeb(readStream(key, { start, end })) as ReadableStream, { status: 206, headers });
  }
  headers.set("Content-Length", String(size));
  return new Response(Readable.toWeb(readStream(key)) as ReadableStream, { status: 200, headers });
}
