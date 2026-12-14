"use client";
import { useState } from "react";
import { Copy, Megaphone, Sparkles } from "lucide-react";
import { api, useAction, useApi, copyText } from "@/lib/client";
import { Badge, Button, Card, CardHeader, Empty, Notice, PageHeader, Select, Skeleton, StatusBadge, Tabs } from "@/components/ui";
import type { MarketingAsset } from "@/lib/types";
import { ago, usd } from "@/lib/format";

type A = MarketingAsset & { productName?: string; mediaUrls: string[] };

export default function MarketingPage() {
  const q = useApi<{ assets: A[]; products: { id: string; name: string; status: string }[]; paidAdsAllowed: boolean; adsBudget: number }>("/api/marketing", { refetchInterval: 8000 });
  const [pid, setPid] = useState("");
  const [tab, setTab] = useState("pending_approval");
  const gen = useAction(() => api("/api/marketing", { body: { action: "generate", productId: pid } }), { success: "Marketing agent is drafting content" });
  const act = useAction((v: { id: string; action: string }) => api("/api/marketing", { body: v }), { success: "Updated" });
  const list = (q.data?.assets ?? []).filter((a) => !tab || a.status === tab);
  return (
    <>
      <PageHeader icon={Megaphone} title="Marketing Studio" sub="Organic content drafted by the Marketing agent for your approval: TikTok and Shorts scripts, Pinterest pins, SEO articles and launch emails with UTM-tracked links. Nothing is posted automatically." />
      <Notice tone={q.data?.paidAdsAllowed ? "amber" : "blue"} className="mb-4" title={q.data?.paidAdsAllowed ? `Paid ads allowed — budget ${usd(q.data.adsBudget, 0)}/month` : "Paid advertising is off (budget $0)"}>{q.data?.paidAdsAllowed ? "Agents still never launch paid campaigns on their own." : "Enable it in Settings only if you want to plan paid campaigns. No agent can spend on ads without explicit authorisation."}</Notice>
      <Card className="mb-4">
        <CardHeader title="Create content" />
        <div className="flex flex-wrap gap-2 p-4">
          <Select className="w-auto min-w-64" value={pid} onChange={(e) => setPid(e.target.value)}><option value="">Choose a product…</option>{q.data?.products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.status.replace(/_/g, " ")})</option>)}</Select>
          <Button variant="primary" disabled={!pid} loading={gen.isPending} onClick={() => gen.mutate(undefined as never)}><Sparkles className="h-4 w-4" />Generate content pack</Button>
        </div>
      </Card>
      <Tabs className="mb-3 w-fit" value={tab} onChange={setTab} items={[{ value: "pending_approval", label: "Awaiting approval" }, { value: "approved", label: "Approved" }, { value: "published", label: "Posted" }, { value: "rejected", label: "Rejected" }, { value: "", label: "All" }]} />
      {q.isLoading ? <Skeleton className="h-64" /> : list.length === 0 ? <Empty icon={Megaphone} title="No content here" sub="Content packs are generated per product (automatically each afternoon for newly published products)." /> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((a) => (
            <Card key={a.id} className="flex flex-col">
              <CardHeader title={a.title} sub={`${a.productName ?? ""} · ${a.format} · ${ago(a.createdAt)}`} actions={<><Badge>{a.channel.replace("_", " ")}</Badge><StatusBadge status={a.status} /></>} />
              <div className="flex-1 space-y-2 p-4">
                {a.mediaUrls[0] && /* eslint-disable-next-line @next/next/no-img-element */ <img src={a.mediaUrls[0]} alt="" className="h-28 w-full rounded-lg border border-line bg-white object-contain" />}
                <p className="whitespace-pre-wrap text-xs">{a.body}</p>
                {a.hashtags.length > 0 && <p className="text-xs text-info">{a.hashtags.map((h) => `#${h.replace(/^#/, "").replace(/\s+/g, "")}`).join(" ")}</p>}
                {a.link ? <p className="truncate text-[11px] text-muted" title={a.link}>{a.link}</p> : <p className="text-[11px] text-warn">Tracked link added once the product is live.</p>}
                <Badge tone={a.generatedBy === "claude" ? "blue" : "gray"}>{a.generatedBy === "claude" ? "Written by Claude" : "Template"}</Badge>
              </div>
              <div className="flex flex-wrap gap-1.5 border-t border-line p-3">
                <Button size="sm" variant="ghost" onClick={() => copyText(`${a.title}\n\n${a.body}\n\n${a.hashtags.map((h) => `#${h.replace(/\s+/g, "")}`).join(" ")}${a.link ? `\n${a.link}` : ""}`, "Copied")}><Copy className="h-3.5 w-3.5" />Copy</Button>
                {a.status === "pending_approval" && <Button size="sm" variant="success" onClick={() => act.mutate({ id: a.id, action: "approve" })}>Approve</Button>}
                {a.status === "pending_approval" && <Button size="sm" variant="outline" onClick={() => act.mutate({ id: a.id, action: "reject" })}>Reject</Button>}
                {a.status === "approved" && <Button size="sm" variant="primary" onClick={() => act.mutate({ id: a.id, action: "posted" })}>Mark posted</Button>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
