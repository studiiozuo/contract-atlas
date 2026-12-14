import { zipSync } from "fflate";
import { route } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Design, DesignVersion } from "@/lib/types";
import { getAsset, readAsset } from "@/lib/storage";

/** Download print files for selected designs as a ZIP (approved version when present, else current). */
export const GET = route(async (req) => {
  await requireRole("viewer");
  const ids = (req.nextUrl.searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 100);
  if (!ids.length) throw new HttpError(400, "No designs selected");
  const files: Record<string, Uint8Array> = {};
  for (const id of ids) {
    const d = await db.get<Design>("designs", id);
    const v = d ? await db.get<DesignVersion>("design_versions", d.approvedVersionId ?? d.currentVersionId ?? "") : null;
    const a = v?.artworkAssetId ? await getAsset(v.artworkAssetId) : null;
    if (!d || !v || !a) continue;
    files[`${d.name.replace(/[^\w-]+/g, "-").toLowerCase()}-${d.id.slice(-6)}-v${v.number}.png`] = await readAsset(a);
  }
  if (!Object.keys(files).length) throw new HttpError(404, "No finished artwork in the selection");
  const zip = zipSync(files, { level: 0 });
  return new Response(Buffer.from(zip), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="print-files-${Date.now()}.zip"` } });
});
