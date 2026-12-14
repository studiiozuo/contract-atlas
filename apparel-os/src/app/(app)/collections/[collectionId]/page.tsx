"use client";
import { use, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Layers, Sparkles } from "lucide-react";
import { api, useAction, useApi } from "@/lib/client";
import { Button, Card, CardHeader, Empty, Notice, PageHeader, Skeleton, Badge } from "@/components/ui";
import { DesignCard } from "@/components/design/card";
import { DesignDrawer } from "@/components/design/drawer";
import { useDesignActions } from "@/components/design/actions";
import type { DesignCardData } from "@/components/design/types";
import type { Collection, Trend } from "@/lib/types";

export default function CollectionPage({ params }: { params: Promise<{ collectionId: string }> }) {
  const { collectionId } = use(params);
  const q = useApi<{ collection: Collection; trend: Trend | null; designs: DesignCardData[] }>(`/api/collections/${collectionId}`, { refetchInterval: 6000 });
  const me = useApi<{ user: { role: string } | null }>("/api/auth/me");
  const actions = useDesignActions({ role: me.data?.user?.role });
  const [open, setOpen] = useState<string | null>(null);
  const gen = useAction((n: number) => api<{ created: string[] }>("/api/designs", { body: { count: n, collectionId } }), { success: (r) => `${r.created.length} designs queued for this collection` });
  if (q.error) return <Notice tone="red" title="Collection not found">{q.error.message}</Notice>;
  const c = q.data?.collection;
  return (
    <>
      <Link href="/collections" className="mb-2 inline-flex items-center gap-1 text-xs text-muted hover:text-fg"><ArrowLeft className="h-3 w-3" />Collections</Link>
      <PageHeader icon={Layers} title={c?.name ?? "…"} sub={c?.category} actions={<Button variant="primary" loading={gen.isPending} onClick={() => gen.mutate(6)}><Sparkles className="h-4 w-4" />Generate 6 for this collection</Button>} />
      {!c ? <Skeleton className="h-40" /> : (
        <div className="mb-4 grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2"><CardHeader title="Brief" /><div className="space-y-2 p-4 text-sm"><p>{c.description}</p><p className="text-muted">{c.branding}</p>{q.data?.trend && <p className="text-xs">Trend: <Link className="text-info" href="/trends">{q.data.trend.title}</Link> (score {q.data.trend.total})</p>}</div></Card>
          <Card>
            <CardHeader title="Branding system" />
            <div className="space-y-3 p-4 text-sm">
              <div><div className="mb-1 text-xs text-muted">Palette · {c.palette.name}</div><div className="flex gap-1">{c.palette.colors.map((h) => <div key={h} className="flex-1"><div className="h-10 rounded-md border border-line" style={{ background: h }} /><div className="mt-0.5 text-center font-mono text-[10px] text-muted">{h}</div></div>)}</div></div>
              <div><div className="text-xs text-muted">Typography</div><div>{c.typography.display} / {c.typography.secondary}</div><div className="text-[11px] text-muted">{c.typography.notes}</div></div>
              {c.concepts.length > 0 && <div><div className="mb-1 text-xs text-muted">Concepts</div><div className="flex flex-wrap gap-1">{c.concepts.map((x) => <Badge key={x}>{x}</Badge>)}</div></div>}
            </div>
          </Card>
        </div>
      )}
      {q.data?.designs.length === 0 ? <Empty icon={Sparkles} title="No designs in this collection yet" /> : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {q.data?.designs.map((d) => <DesignCard key={d.id} d={d} actions={actions} role={me.data?.user?.role} onPreview={() => setOpen(d.id)} />)}
        </div>
      )}
      <DesignDrawer id={open} onClose={() => setOpen(null)} actions={actions} role={me.data?.user?.role} />
      {actions.node}
    </>
  );
}
