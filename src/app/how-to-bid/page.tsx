import Link from "next/link";
import { BID_STEPS, SF1449_ROWS, whoCanBid } from "@/lib/bid-guide";
import { Badge, PageHeader } from "@/components/ui";
import { aiConfigured } from "@/lib/ai/claude";
import { everydaySupply, prettyAgency } from "@/lib/feed-view";
import { readFeed } from "@/lib/sources/feed";
import { screenRestricted } from "@/lib/sources/restricted";
import { getSolicitation, noticeIdFrom, type SolicitationRecord } from "@/lib/sources/solicitation-docs";
import type { Cite } from "@/lib/solicitation-guide";
import { GuideAction, NoticePicker, type PickOption } from "@/components/solicitation-tools";

export const metadata = { title: "How to bid · Contract Atlas" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SET_ASIDES = [
  "No Set aside used",
  "Small Business Set Aside - Total",
  "Historically Underutilized Business (HUBZone) Set-Aside (FAR 19.13)",
  "Service-Disabled Veteran-Owned Small Business (SDVOSB) Set-Aside (FAR 19.14)",
  "Women-Owned Small Business (WOSB) Program Set-Aside (FAR 19.15)",
  "8(a) Set-Aside (FAR 19.8)",
  "Indian Small Business Economic Enterprise",
];

const dueFmt = (iso?: string | null) => {
  if (!iso) return undefined;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago", timeZoneName: "short" });
};

/** Open everyday-supply contracts from the stored Live Feed, soonest deadline first (no SAM.gov request). */
async function pickOptions(): Promise<PickOption[]> {
  const feed = await readFeed().catch(() => null);
  const now = Date.now();
  return (feed?.notices ?? [])
    .filter((n) => n.responseDeadLine && new Date(n.responseDeadLine).getTime() > now)
    .filter((n) => everydaySupply({ psc: n.classificationCode, title: n.title, restricted: screenRestricted(n.title, n.classificationCode).restricted }))
    .sort((a, b) => (a.responseDeadLine ?? "").localeCompare(b.responseDeadLine ?? ""))
    .slice(0, 400)
    .map((n) => {
      const due = new Date(n.responseDeadLine!).toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const parts = (n.fullParentPathName ?? "").split(".");
      const agency = prettyAgency(parts[1] ?? parts[0] ?? "");
      return { id: n.noticeId.toLowerCase(), label: `Due ${due} · ${n.title.slice(0, 70)}${agency ? ` · ${agency.slice(0, 40)}` : ""}` };
    });
}

export default async function HowToBid({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const raw = typeof sp.notice === "string" ? sp.notice : "";
  const notice = raw ? noticeIdFrom(raw) : null;
  const [options, rec] = await Promise.all([pickOptions(), notice ? getSolicitation(notice) : Promise.resolve(null)]);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="How to bid"
        sub="Pick a contract and Contract Atlas reads the documents attached to it on SAM.gov, then lays out the steps that solicitation asks for, each with the page it came from."
      >
        <Link href="/feed" className="rounded-md border border-line px-3 py-2 text-sm text-accent hover:bg-panel-2">← Back to Live Feed</Link>
      </PageHeader>

      <section className="mb-6 rounded-lg border border-line bg-panel p-4">
        <NoticePicker options={options} current={notice ?? undefined} />
        {raw && !notice && <p className="mt-2 text-[13px] text-neg">That isn’t a SAM.gov notice ID or link.</p>}
      </section>

      {notice && !rec && (
        <section className="mb-6 rounded-lg border border-accent/50 bg-panel p-4">
          <h2 className="text-[17px] font-semibold">Read this contract’s attachments</h2>
          <p className="mt-1 text-[14px] text-muted">
            Downloads the files attached to the notice on SAM.gov (the solicitation PDF, Word files) and finds the instructions in them: the form and blocks to fill, what the quote must include, the deadline, where to send it, how the winner is chosen and the clauses that affect who can bid. Takes up to a minute.
          </p>
          <div className="mt-3"><GuideAction notice={notice} action="read" label="Read the attached documents" busyLabel="Reading the documents…" /></div>
        </section>
      )}

      {rec && <SolicitationView rec={rec} ai={aiConfigured()} />}

      {rec ? (
        <details className="mt-8 rounded-lg border border-line bg-panel p-4">
          <summary className="cursor-pointer text-[15px] font-semibold">General steps for any federal supply bid</summary>
          <div className="mt-4">
            <GeneralGuide />
          </div>
        </details>
      ) : (
        <>
          <h2 className="mb-3 mt-2 text-[18px] font-semibold">General steps for any federal supply bid</h2>
          <GeneralGuide />
        </>
      )}

      <p className="my-6 text-[12.5px] text-muted">
        General guidance, not legal advice. Free help: APEX Accelerators (formerly PTACs) coach small businesses on federal bids at no cost.{" "}
        <a href="https://www.apexaccelerators.us/" target="_blank" rel="noreferrer" className="text-accent hover:underline">Find one near you ↗</a>
      </p>
    </div>
  );
}

function CiteLine({ c, url }: { c: Cite; url?: string }) {
  return (
    <blockquote className="mt-1 border-l-2 border-accent/50 pl-3 text-[13px] text-muted [overflow-wrap:anywhere]">
      “{c.quote}”
      <span className="ml-1 whitespace-nowrap text-[12px]">
        — {url ? <a href={url} target="_blank" rel="noreferrer" className="text-accent hover:underline">{c.doc}</a> : c.doc}{c.page ? `, p. ${c.page}` : ""}
      </span>
    </blockquote>
  );
}

function SolicitationView({ rec, ai }: { rec: SolicitationRecord; ai: boolean }) {
  const n = rec.notice;
  const urlOf = (doc: string) => rec.docs.find((d) => d.name === doc)?.url;
  const read = new Date(rec.fetchedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const noText = rec.guide.readable === 0;
  return (
    <section className="min-w-0 space-y-4 [overflow-wrap:anywhere]">
      <div className="rounded-lg border border-line bg-panel p-4">
        <div className="text-[12px] font-semibold uppercase tracking-wide text-accent">Instructions from the solicitation</div>
        <h2 className="mt-1 text-[20px] font-semibold leading-snug">{n.title}</h2>
        <div className="mt-1 text-[13.5px] text-muted">
          {n.solNumber ? `${n.solNumber} · ` : ""}Due {dueFmt(n.deadline) ?? "not stated on SAM.gov"} ·{" "}
          <a href={n.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">SAM.gov notice ↗</a>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5 text-[12px]">
          {rec.docs.map((d) => (
            <a key={d.url} href={d.url} target="_blank" rel="noreferrer" className="max-w-full rounded border border-line px-2 py-1 [overflow-wrap:anywhere] hover:border-accent" title={d.error ?? (d.scanned ? "Scanned image: no text to read" : undefined)}>
              {d.name}{d.kind === "pdf" && d.pages ? ` · ${d.pages} p` : ""}{d.error || d.scanned ? " · not read" : ""}
            </a>
          ))}
          {!rec.docs.length && <span className="text-muted">No attachments on this notice. The instructions are in the notice text on SAM.gov.</span>}
        </div>
        <div className="mt-3 flex flex-wrap items-start gap-3 text-[12.5px] text-muted">
          <span className="pt-2">Read {read}. Quotes are copied from the documents; check them against the original before you rely on them.</span>
          <GuideAction notice={rec.noticeId} action="read" label="Read again" busyLabel="Reading…" variant="default" />
        </div>
      </div>

      {noText && (
        <div className="rounded-lg border border-warn/50 bg-warn/10 p-4 text-[14px]">
          None of the attachments has readable text{rec.guide.unreadable.length ? ` (${rec.guide.unreadable.map((u) => `${u.name}: ${u.why}`).join("; ")})` : ""}. Open them on SAM.gov and read them by eye; the general steps below still apply.
        </div>
      )}

      {!noText && (
        <ol className="space-y-3">
          {rec.guide.steps.map((st, i) => (
            <li key={st.id} className="rounded-lg border border-line bg-panel p-4">
              <div className="flex items-center gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-[14px] font-bold text-bg">{i + 1}</span>
                <h3 className="text-[16px] font-semibold">{st.title}</h3>
              </div>
              <ul className="mt-2 space-y-2.5 text-[14px]">
                {st.items.map((it, j) => (
                  <li key={j} className={it.tone === "warn" ? "text-warn" : undefined}>
                    {it.text}
                    {it.cite && <CiteLine c={it.cite} url={urlOf(it.cite.doc)} />}
                  </li>
                ))}
                {st.notFound.map((nf) => (
                  <li key={nf} className="text-muted">Not found in the attachments: {nf}. Look for it on SAM.gov before you quote.</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}

      {!noText && (
        <div className="rounded-lg border border-line bg-panel p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[16px] font-semibold">Step-by-step, written by Document Intelligence</h3>
            {rec.ai && <Badge>{rec.ai.steps.length} steps · every quote checked</Badge>}
          </div>
          {rec.ai ? (
            <>
              <ol className="mt-3 space-y-3 text-[14px]">
                {rec.ai.steps.map((st, i) => (
                  <li key={i}>
                    <span className="font-semibold">{i + 1}. {st.title}.</span> {st.instruction}
                    <CiteLine c={{ doc: st.doc, page: st.page, quote: st.quote }} url={urlOf(st.doc)} />
                  </li>
                ))}
              </ol>
              {rec.ai.notInDocuments.length > 0 && (
                <div className="mt-3 text-[13.5px]">
                  <span className="font-medium">Not in the documents:</span>{" "}
                  <span className="text-muted">{rec.ai.notInDocuments.join("; ")}</span>
                </div>
              )}
              <p className="mt-3 text-[12px] text-muted">
                Written {new Date(rec.ai.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} from the attachment text.
                {rec.ai.dropped ? ` ${rec.ai.dropped} step(s) were dropped because their quotes weren’t found word for word in the documents.` : ""}
              </p>
            </>
          ) : ai ? (
            <div className="mt-2 text-[14px] text-muted">
              <p className="mb-3">Turns the attachments into plain steps for this contract. Each step keeps a quote; any quote not found word for word on its page is dropped. Uses your AI budget (a few cents to about $0.50 per solicitation).</p>
              <GuideAction notice={rec.noticeId} action="ai" label="Write the steps" busyLabel="Writing (up to a minute)…" variant="default" />
            </div>
          ) : (
            <p className="mt-2 text-[14px] text-muted">Not available: no Anthropic API key is configured (ANTHROPIC_API_KEY). The cited instructions above don’t need it.</p>
          )}
        </div>
      )}
    </section>
  );
}

function GeneralGuide() {
  return (
    <>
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
    </>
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
