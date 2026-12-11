import { orgsForUser } from "@/lib/auth/accounts";
import { db } from "@/lib/db/store";
import { getSettings } from "@/lib/org";
import { requireSession } from "@/lib/page";
import { Shell } from "@/components/shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const [settings, orgs, unread, pending] = await Promise.all([
    getSettings(s.orgId),
    orgsForUser(s.userId),
    db().list("notifications", s.orgId, { read_at: null }, { limit: 100 }).then((n) => n.filter((x) => !x.user_id || x.user_id === s.userId).length),
    db().count("approval_requests", s.orgId, { status: "pending" }),
  ]);
  return (
    <Shell
      user={{ name: s.displayName, email: s.email, role: s.role }}
      org={{ id: s.orgId, name: s.orgName, isDemo: s.isDemo }}
      orgs={orgs.map((o) => ({ id: o.id, name: o.name }))}
      status={{ emergency: settings.emergency_stop, workforce: settings.workforce_state, autonomy: settings.autonomy_mode }}
      unread={unread}
      pendingApprovals={pending}
    >
      {children}
    </Shell>
  );
}
