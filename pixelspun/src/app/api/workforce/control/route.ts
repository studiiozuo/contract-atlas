import { z } from "zod";
import { workforceControl } from "@/lib/controls";
import { body, HttpError, route } from "@/lib/http";
import { ROLE_RANK } from "@/lib/auth/session";

export const POST = route("operator", async (req, s) => {
  const { action } = await body(req, z.object({ action: z.enum(["start", "pause", "emergency_stop", "clear_emergency_stop"]) }));
  if (action === "clear_emergency_stop" && ROLE_RANK[s.role] < ROLE_RANK.admin) throw new HttpError(403, "forbidden", "Only an admin or owner can clear an emergency stop");
  return { settings: await workforceControl(s.orgId, s.userId, action) };
});
