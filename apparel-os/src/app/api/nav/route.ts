import { route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { AgentTask, Design, Notification, Order, SupplierMapping } from "@/lib/types";

export const GET = route(async () => {
  const u = await requireRole("viewer");
  const [designs, notes, maps, orders, tasks] = await Promise.all([db.list<Design>("designs"), db.list<Notification>("notifications"), db.list<SupplierMapping>("supplier_mappings"), db.list<Order>("orders"), db.list<AgentTask>("agent_tasks")]);
  return {
    user: { name: u.name, role: u.role },
    counts: {
      approvals: designs.filter((d) => d.status === "pending_approval").length,
      mappings: maps.filter((m) => m.status !== "verified").length,
      exceptions: orders.filter((o) => o.status === "exception").length,
      unread: notes.filter((n) => !n.read).length,
      running: tasks.filter((t) => t.status === "running").length,
      failed: tasks.filter((t) => t.status === "failed" && Date.now() - new Date(t.finishedAt ?? 0).getTime() < 86400_000).length,
    },
  };
});
