import { promises as fs } from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";
const MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime" };

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = (await params).name;
  if (!/^[a-z0-9]{16}\.(jpg|png|webp|gif|mp4|webm|mov)$/.test(name)) return new Response("Not found", { status: 404 });
  const file = path.join(process.env.LOCAL_DATA_DIR ?? path.join(process.cwd(), ".data"), "uploads", name);
  try {
    const data = await fs.readFile(file);
    return new Response(data, { headers: { "Content-Type": MIME[name.split(".").pop()!], "Cache-Control": "private, max-age=86400" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
