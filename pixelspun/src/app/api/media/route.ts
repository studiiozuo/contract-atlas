import { HttpError, route } from "@/lib/http";
import { mediaResponse } from "@/lib/media";

// Org-scoped media streaming with HTTP Range (video scrubbing). Keys outside the caller's org are refused.
export const GET = route("viewer", async (req, s) => {
  const key = new URL(req.url).searchParams.get("key");
  if (!key) throw new HttpError(400, "missing_key");
  return mediaResponse(req, s.orgId, key);
});
