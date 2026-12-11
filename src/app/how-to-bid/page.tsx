import Link from "next/link";
import { BID_STEPS, SF1449_ROWS, whoCanBid } from "@/lib/bid-guide";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "How to bid · Contract Atlas" };

const SET_ASIDES = [
  "No Set aside used",
  "Small Business Set Aside - Total",
  "Historically Underutilized Business (HUBZone) Set-Aside (FAR 19.13)",
  "Service-Disabled Veteran-Owned Small Business (SDVOSB) Set-Aside (FAR 19.14)",
  "Women-Owned Small Business (WOSB) Program Set-Aside (FAR 19.15)",
  "8(a) Set-Aside (FAR 19.8)",
  "Indian Small Business Economic Enterprise",
];

export default function HowToBid() {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="How to bid on a federal supply contract"
        sub="Eight steps from registration to getting paid. Each solicitation’s own instructions win over this guide: read them first."
      >
        <Link href="/feed" className="rounded-md border border-line px-3 py-2 text-sm text-accent hover:bg-panel-2">← Back to Live Feed</Link>
      </PageHeader>

      {/* Step strip */}
      <ol className="mb-6 grid grid-cols-4 gap-2 md:grid-cols-8">
        {BID_STEPS.map((s) => (
          <li key={s.n}>
            <a href={`#step-${s.n}`} className="flex h-full flex-col items-center gap-1.5 rounded-lg border border-line bg-panel px-2 py-3 text-center hover:border-accent">
              <span className="grid size-8 place-items-center rounded-full bg-accent text-[15px] font-bold text-bg">{s.n}</span>
              <span className="text-[11.5px] leading-tight">{s.title.replace(/ \(.*\)/, "")}</span>
            </a>
          </li>
        ))}
      </ol>

      <div className="relative space-y-4 pl-11 before:absolute before:bottom-4 before:left-[15px] before:top-4 before:w-0.5 before:bg-line">
        {BID_STEPS.map((s) => (
          <section key={s.n} id={`step-${s.n}`} className="relative scroll-mt-20 rounded-lg border border-line bg-panel p-4">
            <span className="absolute -left-11 top-4 grid size-8 place-items-center rounded-full bg-accent text-[15px] font-bold text-bg">{s.n}</span>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[17px] font-semibold">{s.title}</h2>
              <span className="rounded bg-panel-2 px-2 py-0.5 text-[12px] text-muted">{s.time}</span>
            </div>
            <p className="mt-1 text-[14px] text-muted">{s.body}</p>
            <ul className="mt-3 grid gap-1.5 text-[14px] sm:grid-cols-2">
              {s.doThis.map((d) => (
                <li key={d} className="flex gap-2"><span className="mt-0.5 text-accent">✓</span><span>{d}</span></li>
              ))}
            </ul>
            {s.link && <a href={s.link.href} target="_blank" rel="noreferrer" className="mt-3 inline-block text-[13.5px] font-medium text-accent hover:underline">{s.link.label} ↗</a>}
            {s.n === 6 && <FormDiagram />}
          </section>
        ))}
      </div>

      <section className="mt-6 rounded-lg border border-line bg-panel p-4">
        <h2 className="text-[17px] font-semibold">Who can bid: the set-aside on each card</h2>
        <div className="mt-3 divide-y divide-line/70 text-[14px]">
          {SET_ASIDES.map((s) => (
            <div key={s} className="grid gap-1 py-2 sm:grid-cols-[1fr_1.2fr] sm:gap-4">
              <span className="text-muted">{s === "No Set aside used" ? "No set-aside" : s}</span>
              <span>{whoCanBid(s)}</span>
            </div>
          ))}
        </div>
        <a href="https://certify.sba.gov/" target="_blank" rel="noreferrer" className="mt-3 inline-block text-[13.5px] font-medium text-accent hover:underline">SBA certifications ↗</a>
      </section>

      <p className="my-6 text-[12.5px] text-muted">
        General guidance, not legal advice. Free help: APEX Accelerators (formerly PTACs) coach small businesses on federal bids at no cost.{" "}
        <a href="https://www.apexaccelerators.us/" target="_blank" rel="noreferrer" className="text-accent hover:underline">Find one near you ↗</a>
      </p>
    </div>
  );
}

function FormDiagram() {
  return (
    <figure className="mt-4">
      <div className="overflow-hidden rounded-md border-2 border-fg/70 bg-white text-[#1b2430]">
        <div className="flex items-baseline justify-between border-b-2 border-[#1b2430] px-3 py-1.5">
          <span className="text-[12px] font-bold tracking-wide">SOLICITATION/CONTRACT/ORDER FOR COMMERCIAL PRODUCTS AND COMMERCIAL SERVICES</span>
          <span className="hidden text-[11px] sm:inline">STANDARD FORM 1449</span>
        </div>
        {SF1449_ROWS.map((row, r) => (
          <div key={r} className="grid grid-cols-2 border-b border-[#1b2430]/40 last:border-b-0 sm:grid-cols-4">
            {row.map((b) => (
              <div key={b.id} className={`min-h-[58px] border-r border-t border-[#1b2430]/25 px-2 py-1.5 sm:border-t-0 ${b.span === 2 ? "col-span-2" : "col-span-1"} ${b.you ? "bg-[#fff3c4]" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-[10.5px] font-bold">{b.id}</span>
                  {b.you ? <span className="rounded bg-[#d97706] px-1.5 py-0.5 text-[10px] font-bold text-white">YOU FILL</span>
                    : b.hint ? <span className="rounded bg-[#1f3a5f] px-1.5 py-0.5 text-[10px] font-semibold text-white">{b.hint}</span> : null}
                </div>
                <div className="mt-0.5 text-[11.5px] leading-snug">{b.label}</div>
              </div>
            ))}
          </div>
        ))}
      </div>
      <figcaption className="mt-2 text-[12.5px] text-muted">
        Simplified SF 1449. <span className="rounded bg-[#fff3c4] px-1 text-[#1b2430]">Yellow</span> blocks are yours; the rest the government fills or you read.
        Some solicitations also ask for block 12 (discount terms) or a separate price sheet. The blank form is on{" "}
        <a href="https://www.gsa.gov/reference/forms/solicitationcontractorder-for-commercial-products-and-commercial-services" target="_blank" rel="noreferrer" className="text-accent hover:underline">GSA.gov ↗</a>, but always fill the copy attached to the solicitation.
      </figcaption>
    </figure>
  );
}
