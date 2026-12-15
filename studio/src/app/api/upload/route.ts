import { promises as fs } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { fail, handle, ok } from "@/lib/api";
import { newId } from "@/lib/db";

export const dynamic = "force-dynamic";
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };
const MAX = 50 * 1024 * 1024;

/** Portfolio media upload → Supabase Storage (bucket "portfolio") or local .data/uploads. */
export async function POST(req: Request) {
  return handle(async () => {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return fail("No file");
    const ext = TYPES[file.type];
    if (!ext) return fail("Only JPG, PNG, WebP, GIF, MP4, WebM or MOV files");
    if (file.size > MAX) return fail("File too large (50 MB max; link larger videos instead)");
    const name = `${newId()}.${ext}`;
    const bytes = Buffer.from(await file.arrayBuffer());
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
      const { error } = await sb.storage.from("portfolio").upload(name, bytes, { contentType: file.type, upsert: false });
      if (error) return fail(`Storage upload failed: ${error.message}`, 500);
      return ok({ url: sb.storage.from("portfolio").getPublicUrl(name).data.publicUrl });
    }
    const dir = path.join(process.env.LOCAL_DATA_DIR ?? path.join(process.cwd(), ".data"), "uploads");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, name), bytes);
    return ok({ url: `/api/files/${name}` });
  });
}
