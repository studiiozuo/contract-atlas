import { NextResponse, type NextRequest } from "next/server";
import { getAsset, readAsset } from "@/lib/storage";
import { verifyAssetSig } from "@/lib/auth-core";
import { currentUser } from "@/lib/auth";

/** Serves stored files. Access requires a valid HMAC signature (expiring) or a signed-in session. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sp = req.nextUrl.searchParams;
  const signed = await verifyAssetSig(id, sp.get("exp"), sp.get("sig"));
  if (!signed && !(await currentUser())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const a = await getAsset(id);
  if (!a) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const bytes = await readAsset(a);
  const dl = sp.get("download");
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": a.mime,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": signed ? "private, max-age=3600, immutable" : "private, no-store",
      ...(dl ? { "Content-Disposition": `attachment; filename="${dl.replace(/[^\w.-]/g, "_")}"` } : {}),
      "X-Content-Type-Options": "nosniff",
    },
  });
}
