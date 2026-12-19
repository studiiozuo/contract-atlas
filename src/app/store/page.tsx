import Link from "next/link";
import { StoreClient, type StoreService } from "@/components/pw/a-store";
import { SERVICE_TEMPLATES } from "@/lib/pw/pipeline";
import { CATEGORY_LABELS } from "@/lib/pw/scoring";
import { stripeConfigured } from "@/lib/pw/stripe";

export const dynamic = "force-dynamic";

export default async function StorePage({ searchParams }: { searchParams: Promise<{ service?: string; cancelled?: string }> }) {
  const sp = await searchParams;
  const services: StoreService[] = SERVICE_TEMPLATES.map((t) => ({ id: t.id, name: t.name, priceUsd: t.priceUsd, category: CATEGORY_LABELS[t.category] ?? t.category, deliveryDays: t.deliveryDays, includes: t.includes }));
  const payments = stripeConfigured();
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <header className="flex items-center justify-between gap-3 py-5">
        <Link href="/store" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-pw-violet to-pw-cyan font-display text-[13px] font-bold text-pw-ink">PS</span>
          <span className="leading-tight">
            <span className="block font-display text-[15px] font-bold tracking-[0.14em]">PIXELSPUN</span>
            <span className="block text-[10px] font-semibold tracking-[0.18em] text-pw-cyan">DIGITAL LABOR. REAL RESULTS.</span>
          </span>
        </Link>
        <a href="#services" className="rounded-lg border border-pw-line px-3 py-1.5 text-[12.5px] text-pw-muted hover:text-pw-fg">Services</a>
      </header>

      <section className="py-10 sm:py-16">
        <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-pw-cyan">AI-assisted · human-reviewed</div>
        <h1 className="mt-3 max-w-3xl font-display text-[34px] font-bold leading-[1.05] sm:text-[52px]">
          Digital labor. <span className="bg-gradient-to-r from-pw-violet-hi to-pw-cyan bg-clip-text text-transparent">Real results.</span>
        </h1>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-pw-muted">
          Design, SEO, content, websites and automations produced by a supervised team of AI agents. Every deliverable passes automated checks and a human review before it reaches you — and you can follow progress, message us and request revisions in your private order portal.
        </p>
        <ul className="mt-6 grid max-w-3xl gap-2 text-[13px] sm:grid-cols-3">
          {["Fixed, upfront package prices", "Human review before every delivery", "Revisions handled in your portal"].map((x) => (
            <li key={x} className="flex items-center gap-2 rounded-lg border border-pw-line bg-pw-panel/60 px-3 py-2"><span className="text-pw-emerald">✓</span>{x}</li>
          ))}
        </ul>
      </section>

      {sp.cancelled && <div className="mb-4 rounded-xl border border-pw-amber/40 bg-pw-amber/10 px-4 py-2.5 text-[13px] text-pw-amber">Checkout was cancelled — you have not been charged.</div>}

      <StoreClient services={services} initialService={sp.service} paymentsEnabled={payments} />

      <section className="mt-14 grid gap-4 text-[13px] text-pw-muted sm:grid-cols-3">
        <div className="rounded-xl border border-pw-line bg-pw-panel/50 p-4"><div className="mb-1 font-display text-[14px] font-semibold text-pw-fg">How it is made</div>AI agents draft and build; automated quality checks and a person review the work before delivery. We tell you up front that AI is used — that is why we ask for your consent.</div>
        <div className="rounded-xl border border-pw-line bg-pw-panel/50 p-4"><div className="mb-1 font-display text-[14px] font-semibold text-pw-fg">Your files</div>Reference files you upload are used only for your order. Don&apos;t upload passwords, payment details or anything confidential you aren&apos;t allowed to share.</div>
        <div className="rounded-xl border border-pw-line bg-pw-panel/50 p-4"><div className="mb-1 font-display text-[14px] font-semibold text-pw-fg">Payment</div>{payments ? "Payment is processed securely by Stripe. Production starts once Stripe confirms your payment." : "Online payment is not enabled yet: we confirm your quote first and then send a secure payment link."}</div>
      </section>
      <footer className="mt-10 border-t border-pw-line pt-4 text-[11.5px] text-pw-muted">© PixelSpun · Prices in USD · Delivery times are estimates and start after payment and complete requirements.</footer>
    </div>
  );
}
