"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Download, Factory, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api, useApi } from "@/lib/client";
import { Badge, Button, Card, CardHeader, Empty, Field, Input, Modal, Notice, PageHeader, Select, Skeleton, StatusBadge, Tabs, cn } from "@/components/ui";
import type { Channel, SupplierMapping, SupplierProduct } from "@/lib/types";
import { usd } from "@/lib/format";

type M = SupplierMapping & { productName?: string; sku?: string; imageUrl?: string; printFileUrl?: string; garment?: SupplierProduct };

function FulfillmentInner() {
  const sp = useSearchParams();
  const [tab, setTab] = useState<"queue" | "verified" | "garments">(sp.get("tab") === "garments" ? "garments" : "queue");
  const maps = useApi<{ mappings: M[] }>("/api/mappings", { refetchInterval: 8000 });
  const gar = useApi<{ garments: SupplierProduct[] }>("/api/garments");
  const queue = (maps.data?.mappings ?? []).filter((m) => m.status !== "verified");
  const verified = (maps.data?.mappings ?? []).filter((m) => m.status === "verified");
  return (
    <>
      <PageHeader icon={Factory} title="Tapstitch Fulfillment" sub="Assisted workflow: no public Tapstitch API was verified, so this app prepares the print file, instructions and checklist; you set the product up in Tapstitch and confirm the mapping. Tapstitch's native store integrations route orders for fulfillment." />
      {gar.data && !gar.data.garments.some((g) => g.verified) && <Notice className="mb-3" title="No verified garment yet">Garments below are templates with placeholder specs and costs. Open the Garment catalog, enter the exact Tapstitch product ID, print area and cost from your Tapstitch dashboard, and mark it verified. Mappings can only be verified against a verified garment.</Notice>}
      <Tabs className="mb-3 w-fit" value={tab} onChange={setTab} items={[{ value: "queue", label: "Setup queue", count: queue.length }, { value: "verified", label: "Verified mappings", count: verified.length }, { value: "garments", label: "Garment catalog", count: gar.data?.garments.length }]} />
      {tab === "garments" ? <Garments list={gar.data?.garments} /> : maps.isLoading ? <Skeleton className="h-64" /> : (tab === "queue" ? queue : verified).length === 0 ? (
        <Empty icon={Factory} title={tab === "queue" ? "Nothing to set up" : "No verified mappings yet"} sub="Approved designs appear here with their print file and setup instructions." />
      ) : (
        <div className="space-y-3">{(tab === "queue" ? queue : verified).map((m) => <MappingCard key={m.id} m={m} highlight={sp.get("mapping") === m.id} />)}</div>
      )}
    </>
  );
}

function MappingCard({ m, highlight }: { m: M; highlight: boolean }) {
  const [ref, setRef] = useState(m.tapstitchProductRef ?? "");
  const [checks, setChecks] = useState(m.checks.map((c) => c.passed));
  const [chs, setChs] = useState<Channel[]>(m.channelsLinked.length ? m.channelsLinked : ["etsy", "woocommerce", "shopify"]);
  const [busy, setBusy] = useState(false);
  const done = m.status === "verified";
  return (
    <Card className={cn("p-4", highlight && "ring-2 ring-info")}>
      <div className="flex flex-wrap gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={m.imageUrl} alt="" className="h-28 w-24 rounded-lg border border-line bg-white object-contain" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><Link href={`/products/${m.productId}/preview`} className="font-semibold hover:underline">{m.productName}</Link><span className="font-mono text-xs text-muted">{m.sku}</span><StatusBadge status={m.status} /></div>
          <div className="mt-0.5 text-xs text-muted">{m.garment?.name} {m.garment?.verified ? <Badge tone="green">verified garment</Badge> : <Badge tone="amber">unverified garment</Badge>} · {m.placement} print</div>
          {m.printFileUrl && <a href={m.printFileUrl} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg"><Download className="h-3.5 w-3.5" />Download print file (PNG, 300 DPI)</a>}
          {!done && <ol className="mt-3 list-decimal space-y-1 pl-5 text-xs text-muted">{m.instructions.map((s) => <li key={s}>{s}</li>)}</ol>}
          {done && <div className="mt-2 text-sm">Tapstitch ref <b>{m.tapstitchProductRef}</b> · channels {m.channelsLinked.join(", ")} · verified by {m.verifiedBy}</div>}
        </div>
        {!done && (
          <div className="w-full space-y-2 rounded-lg bg-surface-2 p-3 md:w-80">
            <div className="text-xs font-semibold">Confirm setup</div>
            {m.checks.map((c, i) => (
              <label key={c.label} className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5" checked={checks[i]} onChange={(e) => setChecks((x) => x.map((v, j) => (j === i ? e.target.checked : v)))} />{c.label}</label>
            ))}
            <Input className="h-8 text-xs" placeholder="Tapstitch product reference" value={ref} onChange={(e) => setRef(e.target.value)} />
            <div className="flex flex-wrap gap-2 text-xs">{(["etsy", "woocommerce", "shopify"] as Channel[]).map((c) => <label key={c} className="flex items-center gap-1"><input type="checkbox" checked={chs.includes(c)} onChange={(e) => setChs((x) => (e.target.checked ? [...x, c] : x.filter((y) => y !== c)))} />{c}</label>)}</div>
            <Button size="sm" variant="success" className="w-full" loading={busy} disabled={!ref.trim() || checks.some((c) => !c)} onClick={async () => { setBusy(true); try { await api("/api/mappings", { body: { id: m.id, tapstitchRef: ref, checks, channels: chs } }); toast.success("Mapping verified — product is ready to publish"); } catch (e) { toast.error(String(e instanceof Error ? e.message : e)); } finally { setBusy(false); } }}>
              <ShieldCheck className="h-3.5 w-3.5" />Verify mapping
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

const EMPTY: Partial<SupplierProduct> = { name: "", supplierProductId: "", garmentType: "standard_tee", brandModel: "", colors: [{ name: "Black", hex: "#1C1C1E" }], sizes: ["S", "M", "L", "XL", "2XL"], printAreas: [{ placement: "front", widthIn: 12, heightIn: 16, dpi: 300 }, { placement: "back", widthIn: 12, heightIn: 16, dpi: 300 }], baseCost: 0, shippingCost: 0, sizeChart: [] };

function Garments({ list }: { list?: SupplierProduct[] }) {
  const [edit, setEdit] = useState<Partial<SupplierProduct> | null>(null);
  return (
    <>
      <div className="mb-3 flex justify-end"><Button variant="primary" onClick={() => setEdit(EMPTY)}><Plus className="h-4 w-4" />Add garment</Button></div>
      {!list ? <Skeleton className="h-40" /> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((g) => (
            <Card key={g.id} className="p-4">
              <div className="flex items-start justify-between gap-2"><div className="font-semibold">{g.name}</div>{g.verified ? <Badge tone="green"><CheckCircle2 className="h-3 w-3" />Verified</Badge> : <Badge tone="amber">Unverified</Badge>}</div>
              <div className="mt-1 text-xs text-muted">Tapstitch ID: {g.supplierProductId || "— not entered"} · {g.garmentType.replace("_", " ")}</div>
              <div className="mt-2 flex flex-wrap gap-1">{g.colors.map((c) => <span key={c.name} title={c.name} className="h-4 w-4 rounded-sm border border-line" style={{ background: c.hex }} />)}</div>
              <div className="mt-2 text-xs">{g.printAreas.map((a) => `${a.placement} ${a.widthIn}″×${a.heightIn}″`).join(" · ")}</div>
              <div className="mt-1 text-xs">Cost {usd(g.baseCost)} + ship {usd(g.shippingCost)} · sizes {g.sizes.join(" ")}</div>
              <div className="mt-1 text-[11px] text-muted">{g.sourceNote}</div>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setEdit(g)}>Edit / verify</Button>
            </Card>
          ))}
        </div>
      )}
      {edit && <GarmentForm g={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function GarmentForm({ g, onClose }: { g: Partial<SupplierProduct>; onClose: () => void }) {
  const [f, setF] = useState({ ...g, colorsText: (g.colors ?? []).map((c) => `${c.name}:${c.hex}`).join(", "), sizesText: (g.sizes ?? []).join(", "), areasText: (g.printAreas ?? []).map((a) => `${a.placement}:${a.widthIn}x${a.heightIn}`).join(", ") });
  const [busy, setBusy] = useState(false);
  const save = async (verify?: boolean, makeDefault?: boolean) => {
    setBusy(true);
    try {
      const colors = f.colorsText.split(",").map((s) => s.trim()).filter(Boolean).map((s) => { const [name, hex] = s.split(":"); return { name: name.trim(), hex: (hex ?? "#000000").trim() }; });
      const printAreas = f.areasText.split(",").map((s) => s.trim()).filter(Boolean).map((s) => { const [placement, dims] = s.split(":"); const [w, h] = (dims ?? "12x16").split("x").map(Number); return { placement: placement.trim() as "front", widthIn: w, heightIn: h, dpi: 300 }; });
      const { colorsText: _c, sizesText, areasText: _a, ...rest } = f;
      await api("/api/garments", { body: { garment: { ...rest, colors, printAreas, sizes: sizesText.split(",").map((s) => s.trim()).filter(Boolean), baseCost: Number(f.baseCost), shippingCost: Number(f.shippingCost), sourceNote: verify ? "Verified by the operator against the Tapstitch dashboard" : rest.sourceNote }, verify, makeDefault } });
      toast.success(verify ? "Garment verified" : "Saved");
      onClose();
    } catch (e) {
      toast.error(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal wide open onOpenChange={(v) => !v && onClose()} title={g.id ? `Edit ${g.name}` : "Add garment"} description="Copy every value from the Tapstitch dashboard. Verification means you confirmed them against the live catalog." footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="outline" loading={busy} onClick={() => save()}>Save</Button><Button variant="success" loading={busy} disabled={!f.supplierProductId} onClick={() => save(true, true)}>Verify & make default</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name" className="col-span-2"><Input value={f.name ?? ""} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Tapstitch product ID"><Input value={f.supplierProductId ?? ""} onChange={(e) => setF({ ...f, supplierProductId: e.target.value })} /></Field>
        <Field label="Type"><Select value={f.garmentType} onChange={(e) => setF({ ...f, garmentType: e.target.value as SupplierProduct["garmentType"] })}><option value="standard_tee">Standard tee</option><option value="heavyweight_tee">Heavyweight tee</option><option value="oversized_tee">Oversized tee</option><option value="hoodie">Hoodie</option><option value="sweatpants">Sweatpants</option></Select></Field>
        <Field label="Base cost (USD)"><Input type="number" step="0.01" value={f.baseCost ?? 0} onChange={(e) => setF({ ...f, baseCost: Number(e.target.value) })} /></Field>
        <Field label="Shipping cost (USD)"><Input type="number" step="0.01" value={f.shippingCost ?? 0} onChange={(e) => setF({ ...f, shippingCost: Number(e.target.value) })} /></Field>
        <Field label="Colours (Name:#hex, …)" className="col-span-2"><Input value={f.colorsText} onChange={(e) => setF({ ...f, colorsText: e.target.value })} /></Field>
        <Field label="Sizes"><Input value={f.sizesText} onChange={(e) => setF({ ...f, sizesText: e.target.value })} /></Field>
        <Field label="Print areas (placement:WxH inches)"><Input value={f.areasText} onChange={(e) => setF({ ...f, areasText: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

export default function FulfillmentPage() {
  return <Suspense><FulfillmentInner /></Suspense>;
}
