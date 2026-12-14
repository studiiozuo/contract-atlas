"use client";
import Link from "next/link";
import { useState } from "react";
import { Layers, Plus } from "lucide-react";
import { api, useAction, useApi } from "@/lib/client";
import { Button, Card, Empty, Field, Input, Modal, PageHeader, Select, Skeleton, Badge, DemoBadge } from "@/components/ui";
import type { Collection } from "@/lib/types";

type Col = Collection & { designCount: number; approved: number; published: number };

export default function CollectionsPage() {
  const q = useApi<{ collections: Col[] }>("/api/collections");
  const cats = useApi<{ categories: { name: string }[] }>("/api/trends");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ category: "", name: "" });
  const create = useAction(() => api<{ collection: Collection }>("/api/collections", { body: form }), { success: "Collection planned", onDone: (r) => (location.href = `/collections/${r.collection.id}`) });
  return (
    <>
      <PageHeader icon={Layers} title="Collections" sub="Cohesive capsules with a shared palette, typography and concept list. Generated from trends or created manually." actions={<Button variant="primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New collection</Button>} />
      {q.isLoading ? <Skeleton className="h-48" /> : !q.data?.collections.length ? <Empty icon={Layers} title="No collections yet" sub="Plan one from a trend in Trend Radar, or create a custom collection." action={<Button variant="primary" onClick={() => setOpen(true)}>New collection</Button>} /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.collections.map((c) => (
            <Link key={c.id} href={`/collections/${c.id}`}>
              <Card className="h-full p-4 transition-shadow hover:shadow-lg">
                <div className="flex gap-1">{c.palette.colors.map((h) => <span key={h} className="h-8 flex-1 rounded-md border border-line" style={{ background: h }} />)}</div>
                <div className="mt-3 flex items-center gap-2"><h3 className="font-semibold">{c.name}</h3>{c.custom && <Badge>custom</Badge>}{c.demo && <DemoBadge />}</div>
                <div className="text-xs text-muted">{c.category}</div>
                <p className="mt-2 line-clamp-2 text-sm text-muted">{c.description}</p>
                <div className="mt-3 flex gap-3 text-xs"><span><b>{c.designCount}</b> designs</span><span><b>{c.approved}</b> approved</span><span><b>{c.published}</b> published</span></div>
              </Card>
            </Link>
          ))}
        </div>
      )}
      <Modal open={open} onOpenChange={setOpen} title="New collection" description="The Collection Strategist plans the palette, typography and concepts." footer={<><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" loading={create.isPending} disabled={!form.category} onClick={() => create.mutate(undefined as never)}>Create</Button></>}>
        <div className="space-y-3">
          <Field label="Category"><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option value="">Choose…</option>{cats.data?.categories.map((c) => <option key={c.name}>{c.name}</option>)}</Select></Field>
          <Field label="Name (optional)"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        </div>
      </Modal>
    </>
  );
}
