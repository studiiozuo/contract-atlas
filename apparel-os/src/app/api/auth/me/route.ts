import { route } from "@/lib/api";
import { currentUser } from "@/lib/auth";
import { authEnabled } from "@/lib/auth-core";
export const GET = route(async () => {
  const u = await currentUser();
  return { user: u ? { id: u.id, name: u.name, role: u.role, email: u.email } : null, authEnabled: authEnabled() };
});
