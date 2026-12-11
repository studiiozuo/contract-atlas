import { db } from "@/lib/db/store";
import { route } from "@/lib/http";
import { TASK_STATUSES, type TaskStatus } from "@/lib/db/types";

export const GET = route("viewer", async (req, s) => {
  const st = new URL(req.url).searchParams.get("status");
  const status = st ? (st.split(",").filter((x) => (TASK_STATUSES as readonly string[]).includes(x)) as TaskStatus[]) : undefined;
  return { tasks: await db().list("agent_tasks", s.orgId, status ? { status } : {}, { orderBy: "created_at", desc: true, limit: 200 }) };
});
