import { db } from "@/lib/db/store";
import { json } from "@/lib/http";
import { video } from "@/lib/video/client";

// Liveness/readiness. Reports dependency state honestly; no secrets.
export async function GET() {
  const store = db();
  let database = "ok";
  try {
    await store.listOrgIds();
  } catch {
    database = "error";
  }
  let videoService = "unreachable";
  try {
    const h = await video.health();
    videoService = h.ok ? "ok" : "degraded";
  } catch {
    /* unreachable */
  }
  return json({ ok: database === "ok", database, driver: store.driver, video_service: videoService });
}
