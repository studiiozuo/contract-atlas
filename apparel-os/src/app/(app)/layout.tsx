import { redirect } from "next/navigation";
import { connection } from "next/server";
import { currentUser } from "@/lib/auth";
import { AppShell } from "@/components/shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await connection(); // always render per request: the auth decision must never be baked in at build time
  if (!(await currentUser())) redirect("/login");
  return <AppShell>{children}</AppShell>;
}
