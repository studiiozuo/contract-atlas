import { route, body, actorOf } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db, now } from "@/lib/db";
import type { CustomerInquiry, Order } from "@/lib/types";
import { enqueue } from "@/lib/agents/queue";
import { audit } from "@/lib/services/events";

export const GET = route(async (req) => {
  await requireRole("viewer");
  const status = req.nextUrl.searchParams.get("status");
  const orders = (await db.list<Order>("orders")).filter((o) => !status || o.status === status).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const inquiries = (await db.list<CustomerInquiry>("customer_inquiries")).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { orders: orders.slice(0, 300), inquiries };
});

export const POST = route(async (req) => {
  const u = await requireRole("editor");
  const b = await body<{ action: "sync" | "triage" | "reply" | "resolve" | "add_inquiry"; id?: string; reply?: string; inquiry?: Partial<CustomerInquiry> }>(req);
  if (b.action === "sync") return { task: await enqueue("orders.sync", { manual: true }, { label: "Manual order sync", idempotencyKey: `sync:manual:${new Date().toISOString().slice(0, 16)}` }) };
  if (b.action === "triage") return { task: await enqueue("cx.triage", {}, { label: "Triage inquiries" }) };
  if (b.action === "add_inquiry") {
    const q = b.inquiry ?? {};
    if (!q.subject || !q.message) throw new HttpError(400, "Subject and message required");
    const doc: CustomerInquiry = { id: `inq_${Date.now().toString(36)}`, channel: (q.channel as CustomerInquiry["channel"]) ?? "email", orderId: q.orderId, subject: q.subject.slice(0, 200), message: q.message.slice(0, 5000), category: "other", status: "new", createdAt: now() };
    await db.upsert("customer_inquiries", doc);
    await enqueue("cx.triage", {}, { label: "Triage inquiries", idempotencyKey: `cx:${doc.id}` });
    return { inquiry: doc };
  }
  const q = b.id ? await db.get<CustomerInquiry>("customer_inquiries", b.id) : null;
  if (!q) throw new HttpError(404, "Inquiry not found");
  // Replies are copied by the operator into the channel's inbox — this app never emails customers by itself.
  await db.upsert("customer_inquiries", { ...q, draftReply: b.reply ?? q.draftReply, status: b.action === "resolve" ? "resolved" : "sent" });
  await audit(actorOf(u), `inquiry.${b.action}`, { kind: "inquiry", id: q.id });
  return { ok: true };
});
