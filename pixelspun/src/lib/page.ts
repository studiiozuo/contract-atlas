import "server-only";
import { notFound, redirect } from "next/navigation";
import { getSession, type Session } from "./auth/session";

/** For server components: the verified session, or redirect to /login. */
export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}
/** Valid UUID or 404 (avoids DB errors on junk params). */
export function uuidOr404(v: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) notFound();
  return v;
}
/** JSON-safe copy for passing rows to client components. */
export const plain = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
export const daysAgo = (n: number) => new Date(Date.now() - n * 86400000);
