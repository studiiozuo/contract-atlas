"use client";
import Link from "next/link";
import { useState } from "react";
import { ScrollText } from "lucide-react";
import { useApi } from "@/lib/client";
import { Card, PageHeader, Skeleton, Tabs } from "@/components/ui";
import { ActivityFeed } from "@/components/feed";
import type { AuditLog } from "@/lib/types";
import { ago } from "@/lib/format";
import { entityHref } from "@/lib/links";

export default function ActivityPage() {
  const [tab, setTab] = useState<"events" | "audit">("events");
  const q = useApi<{ audits: AuditLog[] }>(`/api/events?audit=1&limit=300`, { enabled: tab === "audit", refetchInterval: 10_000 });
  return (
    <>
      <PageHeader icon={ScrollText} title="Activity & Audit Log" sub="Every agent event and every human decision (approvals, rejections, publishing, settings, credentials) is recorded." />
      <Tabs className="mb-3 w-fit" value={tab} onChange={setTab} items={[{ value: "events", label: "Agent activity" }, { value: "audit", label: "Audit log" }]} />
      <Card>
        {tab === "events" ? <ActivityFeed limit={200} /> : !q.data ? <Skeleton className="m-4 h-64" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b border-line text-left text-xs text-muted"><tr><th className="p-3">When</th><th>Actor</th><th>Action</th><th>Entity</th><th className="pr-3">Detail</th></tr></thead>
              <tbody className="divide-y divide-line">
                {q.data.audits?.map((a) => {
                  const href = a.entity ? entityHref(a.entity) : undefined;
                  return (
                    <tr key={a.id}>
                      <td className="whitespace-nowrap p-3 text-xs text-muted" title={a.at}>{ago(a.at)}</td>
                      <td>{a.actor}</td>
                      <td className="font-mono text-xs">{a.action}</td>
                      <td className="text-xs">{a.entity ? href ? <Link className="text-info hover:underline" href={href}>{a.entity.kind} {a.entity.id}</Link> : `${a.entity.kind} ${a.entity.id}` : "—"}</td>
                      <td className="max-w-xs truncate pr-3 text-xs text-muted" title={a.detail}>{a.detail ?? ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
