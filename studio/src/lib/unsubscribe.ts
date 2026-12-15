import "server-only";
import { readToken } from "@/lib/auth";
import { db, newId, nowIso } from "@/lib/db";
import { haltOutreach } from "@/lib/agents/handlers/sales";
import { activity } from "@/lib/services";
import type { Communication, Contact, Suppression } from "@/lib/types";


/** Public unsubscribe (signed token). POST supports RFC 8058 one-click from mail clients. */
export async function unsubscribe(token: string | null): Promise<boolean> {
  if (!token) return false;
  const email = await readToken("unsub", token);
  if (!email) return false;
  await db.upsert<Suppression>("suppression_list", { id: email, value: email, kind: "email", reason: "unsubscribed", addedAt: nowIso() });
  const contacts = (await db.list<Contact>("contacts")).filter((c) => c.email?.toLowerCase() === email);
  for (const c of contacts) {
    await haltOutreach(c.companyId, "Unsubscribed");
    await db.upsert<Communication>("communication_history", { id: newId("cm_"), companyId: c.companyId, contactId: c.id, direction: "inbound", channel: "email", summary: "Recipient unsubscribed", outcome: "unsubscribed", at: nowIso() });
  }
  await activity("security", `Unsubscribe processed (${contacts.length} contact record(s))`);
  return true;
}

