import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db/store";
import { PLATFORMS } from "@/lib/db/types";
import { actorOf, body, route } from "@/lib/http";

export const GET = route("viewer", async (_req, s) => ({ accounts: await db().list("social_accounts", s.orgId) }));
// Accounts the user already owns and operates; recorded for manual publishing + per-account daily limits.
export const POST = route("admin", async (req, s) => {
  const i = await body(req, z.object({ platform: z.enum(PLATFORMS), handle: z.string().trim().regex(/^@?[\w.\-]{1,60}$/), display_name: z.string().max(100).default(""), daily_post_limit: z.number().int().min(1).max(20).default(3) }));
  const a = await db().insert("social_accounts", { org_id: s.orgId, platform: i.platform, handle: i.handle.replace(/^@/, ""), display_name: i.display_name, connection: "manual", status: "active", daily_post_limit: i.daily_post_limit });
  await audit(s.orgId, actorOf(s), "social_account.add", { table: "social_accounts", id: a.id });
  return { account: a };
});
