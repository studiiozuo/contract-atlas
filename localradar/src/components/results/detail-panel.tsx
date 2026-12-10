"use client";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, BadgeCheck, Bookmark, BookmarkCheck, Clock, ExternalLink, FileSearch, Globe, Loader2, Map as MapIcon, MapPin, MessageSquarePlus, Phone, PhoneCall,
  RefreshCw, ShieldCheck, Star, Trash2, UserCheck, Info, Minus, Plus, Image as ImageIcon, Mail, UserRound, Pencil, Check as Check2,
} from "lucide-react";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { get, log, set, setContact, useStore } from "@/lib/store/store";
import type { Row } from "@/lib/store/selectors";
import { approveAndLoadDetails, checkWebsite, loadDetails, requestResearch } from "@/lib/agents/orchestrator";
import { ApiError } from "@/lib/agents/api";
import { getCategory } from "@/lib/categories";
import { formatDistance } from "@/lib/geo";
import { TIERS } from "@/lib/scoring";
import { EMAIL_RE, PIPELINE_STAGES, type PipelineStage } from "@/lib/types";
import { formatUsd, priceOf } from "@/lib/pricing";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { NativeSelect, Textarea } from "../ui/input";
import { PlacePhoto } from "./place-photo";
import { cn, timeAgo } from "@/lib/utils";

export function saveRef(b: Row, patch: Partial<import("@/lib/store/store").SavedRef> = {}) {
  const now = new Date().toISOString();
  set((s) => {
    const cur = s.refs[b.id];
    return {
      refs: {
        ...s.refs,
        [b.id]: {
          placeId: b.id,
          source: b.source,
          stage: cur?.stage ?? "saved",
          favorite: cur?.favorite ?? false,
          campaignIds: cur?.campaignIds ?? [],
          savedAt: cur?.savedAt ?? now,
          updatedAt: now,
          // Only synthetic names are stored; Google names are re-fetched when needed.
          label: b.source === "demo" ? b.name : cur?.label,
          ...patch,
        },
      },
    };
  });
}

export function DetailPanel({ b }: { b: Row }) {
  const { details, check, research, ref, allNotes, campaigns, assessment, mode, pixelspun } = useStore(
    useShallow((s) => ({
      details: s.details[b.id],
      check: b.website ? s.checks[b.website] : undefined,
      research: s.research[b.id],
      ref: s.refs[b.id],
      allNotes: s.notes,
      campaigns: s.campaigns,
      assessment: s.assessments[b.id],
      mode: s.mode,
      pixelspun: s.pixelspun,
    })),
  );
  const notes = useMemo(() => allNotes.filter((n) => n.placeId === b.id), [allNotes, b.id]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<{ msg: string; budget: boolean } | null>(null);
  const [noteText, setNoteText] = useState("");
  const [showPhotos, setShowPhotos] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const cat = getCategory(b.categoryId ?? "");
  const tier = TIERS[b.score.tier];

  const load = async (approve = false) => {
    setLoading(true);
    setErr(null);
    try {
      if (approve) await approveAndLoadDetails(b);
      else await loadDetails(b);
    } catch (e) {
      setErr({ msg: (e as Error).message, budget: e instanceof ApiError && e.code === "budget" });
    } finally {
      setLoading(false);
    }
  };

  // Details are fetched only when the panel is opened, once per session.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open (external system)
    if (!get().details[b.id]) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.id]);

  const d = details;
  const phone = d?.phone ?? b.phone;
  const website = d?.website ?? b.website;
  const mapsUrl = d?.googleMapsUri ?? b.googleMapsUri ?? (b.source === "google" ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.name)}&query_place_id=${b.id}` : undefined);

  const addNote = () => {
    const t = noteText.trim();
    if (!t) return;
    set((s) => ({ notes: [...s.notes, { id: crypto.randomUUID(), placeId: b.id, text: t.slice(0, 2000), at: new Date().toISOString() }] }));
    if (!get().refs[b.id]) saveRef(b);
    log("archivist", `Note added for ${b.name}.`);
    setNoteText("");
  };

  return (
    <div className="flex h-full flex-col" data-testid="detail-panel">
      <div className="flex items-center gap-2 border-b border-line px-2 py-2">
        <Button size="icon-sm" variant="ghost" onClick={() => set({ detailOpen: false })} aria-label="Back to results" data-testid="detail-back">
          <ArrowLeft />
        </Button>
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Business intelligence</span>
        {b.source === "demo" && <Badge variant="demo" className="ml-auto">DEMO RECORD</Badge>}
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto">
        <div className="relative">
          {showPhotos && b.source === "google" && (d?.photoNames?.length ?? 0) > 0 ? (
            <div className="scroll-thin flex snap-x gap-1 overflow-x-auto p-2">
              {d!.photoNames!.slice(0, 4).map((n) => (
                <PlacePhoto key={n} b={b} name={n} enabled width={480} className="h-36 w-56 shrink-0 snap-start rounded-lg" />
              ))}
            </div>
          ) : (
            <div className="p-2">
              <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-line" style={{ background: `linear-gradient(135deg, ${cat?.color ?? "#64748b"}22, transparent)` }}>
                {b.source === "google" && (b.photoNames?.length || d?.photoNames?.length) ? (
                  <Button size="sm" variant="secondary" onClick={() => setShowPhotos(true)}>
                    <ImageIcon /> Load photos (~{formatUsd(priceOf("photo"))} each)
                  </Button>
                ) : (
                  <span className="text-[12px] text-muted">{b.source === "demo" ? "No photos for synthetic records" : "No photos listed"}</span>
                )}
              </div>
            </div>
          )}
          {showPhotos && d?.photoAttributions?.length ? <p className="px-3 text-[10px] text-muted">Photo: {d.photoAttributions.join(", ")} · via Google</p> : null}
        </div>

        <div className="px-3 pb-3 pt-1">
          <h2 className="text-[17px] font-semibold leading-tight" data-testid="detail-name">
            {b.name}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
            <span className="size-2 rounded-full" style={{ background: cat?.color }} />
            {d?.primaryTypeLabel ?? b.primaryTypeLabel ?? cat?.label}
            {b.rating != null && (
              <span className="flex items-center gap-0.5">
                · <Star className="size-3 fill-amber text-amber" /> <b className="text-fg">{(d?.rating ?? b.rating).toFixed(1)}</b> ({d?.userRatingCount ?? b.userRatingCount} reviews)
              </span>
            )}
          </div>
          {d?.editorialSummary && <p className="mt-2 text-[12.5px] text-muted">“{d.editorialSummary}” — Google</p>}

          {/* Actions */}
          <div className="mt-3 grid grid-cols-2 gap-1.5">
            <ActionLink href={mapsUrl} icon={<MapIcon />} label="View on Google Maps" disabled={!mapsUrl} hint={b.source === "demo" ? "Demo record" : undefined} />
            <ActionLink href={website} icon={<Globe />} label="Visit website" disabled={!website} hint={!website ? "No website listed" : undefined} />
            <ActionLink href={phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : undefined} icon={<PhoneCall />} label="Call business" disabled={!phone || b.source === "demo"} hint={!phone ? "No phone listed" : b.source === "demo" ? "Demo number" : undefined} />
            <ActionLink
              href={b.email ? `mailto:${b.email}` : undefined}
              icon={<Mail />}
              label="Email owner"
              disabled={!b.email || b.contactSource === "demo"}
              hint={!b.email ? "No email listed" : b.contactSource === "demo" ? "Demo address" : undefined}
              testid="email-owner"
            />
            <Button
              size="sm"
              variant={ref ? "blue" : "secondary"}
              onClick={() => {
                if (ref) {
                  saveRef(b, { favorite: !ref.favorite });
                } else {
                  saveRef(b);
                  log("archivist", `Saved reference to ${b.name} (place ID only${b.source === "demo" ? ", demo" : ""}).`);
                  toast.success("Business reference saved");
                }
              }}
              data-testid="save-business"
            >
              {ref ? <BookmarkCheck /> : <Bookmark />} {ref ? (ref.favorite ? "Unfavorite" : "Favorite") : "Save reference"}
            </Button>
            <Button
              size="sm"
              variant={ref?.stage === "contacted" ? "blue" : "secondary"}
              onClick={() => {
                saveRef(b, { stage: "contacted", contactedAt: new Date().toISOString() });
                log("archivist", `Marked ${b.name} as contacted.`);
              }}
              data-testid="mark-contacted"
            >
              <UserCheck /> Mark contacted
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy === "research"}
              onClick={async () => {
                setBusy("research");
                if (b.website && !check) await checkWebsite(b);
                await requestResearch(b);
                setBusy(null);
              }}
              data-testid="request-research"
            >
              {busy === "research" ? <Loader2 className="animate-spin" /> : <FileSearch />} Request research
            </Button>
          </div>

          <div className="mt-2 grid grid-cols-[1fr_1fr] gap-1.5">
            <NativeSelect
              aria-label="Pipeline stage"
              value={ref?.stage ?? ""}
              onChange={(e) => {
                const stage = e.target.value as PipelineStage;
                saveRef(b, { stage, ...(stage === "contacted" ? { contactedAt: new Date().toISOString() } : {}) });
                log("archivist", `${b.name} → ${PIPELINE_STAGES.find((p) => p.id === stage)?.label}.`);
              }}
              className="h-7 text-[12px]"
              data-testid="stage-select"
            >
              <option value="" disabled>
                Pipeline stage…
              </option>
              {PIPELINE_STAGES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label="Add to campaign"
              value=""
              onChange={(e) => {
                const id = e.target.value;
                if (!id) return;
                const cur = get().refs[b.id];
                saveRef(b, { campaignIds: [...new Set([...(cur?.campaignIds ?? []), id])] });
                toast.success(`Added to ${campaigns.find((c) => c.id === id)?.name}`);
              }}
              className="h-7 text-[12px]"
              data-testid="campaign-select"
            >
              <option value="">{campaigns.length ? "Add to campaign…" : "No campaigns yet"}</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {ref?.campaignIds.includes(c.id) ? "✓ " : ""}
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>

        {/* Listing facts */}
        <Section title="Listing" aside={<SourceTag demo={b.source === "demo"} />}>
          {loading && !d && (
            <div className="space-y-1.5">
              <div className="skeleton h-3 w-2/3 rounded" />
              <div className="skeleton h-3 w-1/2 rounded" />
            </div>
          )}
          {err && (
            <div className="mb-2 rounded-lg border border-amber/40 bg-amber/10 p-2 text-[12px] text-amber">
              {err.msg}
              <div className="mt-1.5 flex gap-1.5">
                {err.budget ? (
                  <Button size="sm" variant="amber" onClick={() => void load(true)}>
                    Approve {formatUsd(priceOf("details.enterprise"))} and load
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => void load()}>
                    <RefreshCw /> Retry
                  </Button>
                )}
              </div>
            </div>
          )}
          <Fact icon={<MapPin />} label="Address" value={d?.address ?? b.address} />
          <Fact icon={<Phone />} label="Public phone" value={phone} missing={b.phoneState === "not_requested" && !d ? "Not retrieved" : "No phone listed"} />
          <ContactFacts b={b} />
          <Fact
            icon={<Globe />}
            label="Website"
            value={website ? <a href={website} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-blue hover:underline">{website.replace(/^https?:\/\//, "")}</a> : undefined}
            missing={b.websiteState === "not_requested" && !d ? "Not retrieved" : "No website listed on Google (not confirmed absent)"}
          />
          <Fact icon={<BadgeCheck />} label="Listing status" value={statusLabel(d?.status ?? b.status)} />
          <Fact icon={<MapPin />} label="Distance" value={`${formatDistance(b.distanceM)} from ${useStore.getState().params.locationLabel}`} />
          {d?.weekdayHours?.length ? (
            <div className="mt-1.5">
              <div className="mb-1 flex items-center gap-1.5 text-[11px] text-muted">
                <Clock className="size-3.5" /> Hours {d.openNow != null && <Badge variant={d.openNow ? "green" : "default"}>{d.openNow ? "Open now" : "Closed now"}</Badge>}
              </div>
              <ul className="grid gap-0.5 pl-5 text-[12px]">
                {d.weekdayHours.map((h) => (
                  <li key={h} className="tabular">
                    {h}
                  </li>
                ))}
              </ul>
            </div>
          ) : d ? (
            <Fact icon={<Clock />} label="Hours" value={undefined} missing="No hours listed" />
          ) : null}
          <p className="mt-2 text-[10.5px] text-muted">
            Source: {b.source === "demo" ? "synthetic demo generator" : `Google Places API (${b.method === "text" ? "text search" : "nearby search"}${d ? " + place details" : ""})`} · retrieved{" "}
            {new Date(d?.retrievedAt ?? b.retrievedAt).toLocaleString()}
          </p>
        </Section>

        {/* Opportunity */}
        {pixelspun && (
          <Section title="PixelSpun opportunity" aside={<span className="tabular text-[13px] font-semibold" style={{ color: tier.color }}>{b.score.score} · {tier.label}</span>}>
            <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-bg-2">
              <div className="h-full rounded-full" style={{ width: `${b.score.score}%`, background: tier.color }} />
            </div>
            <ul className="space-y-0.5 text-[12px]" data-testid="score-factors">
              {b.score.factors.map((f) => (
                <li key={f.label} className="flex justify-between gap-2">
                  <span className={cn(f.kind === "negative" ? "text-muted" : "")}>{f.label}</span>
                  <span className={cn("tabular shrink-0", f.points > 0 ? "text-radar" : f.points < 0 ? "text-danger" : "text-muted")}>
                    {f.points > 0 ? "+" : ""}
                    {f.points}
                  </span>
                </li>
              ))}
            </ul>
            {b.score.capped && <p className="mt-1 text-[11.5px] text-amber">{b.score.capped}</p>}
            {b.score.missing.length > 0 && (
              <p className="mt-2 text-[11.5px] text-muted">
                <Info className="mr-1 inline size-3" />
                Unknown (scored 0, not negative): {b.score.missing.join("; ")}.
              </p>
            )}
            <ManualAssessment id={b.id} value={assessment} />
          </Section>
        )}

        {/* Independent website check */}
        {b.website && (
          <Section title="Independent website check" aside={<Badge variant="purple">not Google data</Badge>}>
            {check ? (
              <div className="grid grid-cols-2 gap-1 text-[12px]">
                <Check ok={check.reachable} label={check.reachable ? `Loads (HTTP ${check.status})` : `Not reachable: ${check.error ?? check.status}`} />
                <Check ok={check.https} label={check.https ? "HTTPS" : "No HTTPS"} />
                <Check ok={!!check.hasViewport} label={check.hasViewport ? "Mobile viewport tag" : "No mobile viewport tag"} />
                <Check ok={(check.responseMs ?? 0) < 3000} label={`First response ${check.responseMs ?? "—"} ms`} />
                {check.copyrightYear && <Check ok={check.copyrightYear > new Date().getFullYear() - 3} label={`Footer © ${check.copyrightYear}`} />}
                <p className="col-span-2 mt-1 text-[10.5px] text-muted">
                  {check.source === "demo" ? "Simulated for a demo record." : "Fetched directly from the business website;"} checked {timeAgo(check.checkedAt)}.
                </p>
              </div>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => void checkWebsite(b)} data-testid="check-website">
                <ShieldCheck /> Check website availability
              </Button>
            )}
          </Section>
        )}

        {research && (
          <Section title="Analyst summary" aside={<Badge variant="purple">{research.generator}</Badge>}>
            <p className="text-[12.5px] leading-relaxed">{research.summary}</p>
            {research.strengths.length > 0 && <List title="Signals" items={research.strengths} />}
            {research.gaps.length > 0 && <List title="Missing information" items={research.gaps} />}
            {research.nextSteps.length > 0 && <List title="Suggested next steps" items={research.nextSteps} />}
            <p className="mt-1 text-[10.5px] text-muted">Generated {timeAgo(research.at)} from listing facts, the independent check and your notes. Verify before acting.</p>
          </Section>
        )}

        {/* User notes — kept separate from Google content */}
        <Section title="Your notes" aside={<Badge>user-generated</Badge>}>
          <Textarea value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Add a private note…" rows={2} aria-label="New note" data-testid="note-input" />
          <Button size="sm" variant="secondary" className="mt-1.5" onClick={addNote} disabled={!noteText.trim()} data-testid="add-note">
            <MessageSquarePlus /> Add note
          </Button>
          <ul className="mt-2 space-y-1.5">
            {notes.map((n) => (
              <li key={n.id} className="group rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-[12.5px]" data-testid="note-item">
                <p className="whitespace-pre-wrap">{n.text}</p>
                <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-muted">
                  {timeAgo(n.at)}
                  <button aria-label="Delete note" onClick={() => set((s) => ({ notes: s.notes.filter((x) => x.id !== n.id) }))} className="opacity-0 group-hover:opacity-100">
                    <Trash2 className="size-3" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Section>
        {mode === "live" && b.source === "google" && <p className="px-3 pb-3 text-[10px] text-muted">Listing content © Google. Not stored beyond this session; saved references keep only the place ID.</p>}
      </div>
    </div>
  );
}

/** Owner and email, with where they came from, and a small inline editor. Google does
 * not supply either, so live records start empty until the user adds them. */
function ContactFacts({ b }: { b: Row }) {
  const [editing, setEditing] = useState(false);
  const [owner, setOwner] = useState("");
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const emailOk = !email.trim() || EMAIL_RE.test(email.trim());
  const has = !!(b.ownerName || b.email);
  const sourceNote = b.contactSource === "you" ? "Added by you" : b.contactSource === "demo" ? "Synthetic demo contact" : "Google does not provide owner or email";

  const open = () => {
    setOwner(b.ownerName ?? "");
    setEmail(b.email ?? "");
    setTouched(false);
    setEditing(true);
  };
  const save = () => {
    setTouched(true);
    if (!emailOk) {
      document.getElementById(`email-${b.id}`)?.focus();
      return;
    }
    setContact(b.id, { ownerName: owner, email });
    if (!get().refs[b.id]) saveRef(b);
    log("archivist", owner.trim() || email.trim() ? `Contact saved for ${b.name} (entered by you).` : `Contact cleared for ${b.name}.`);
    toast.success(owner.trim() || email.trim() ? "Contact saved" : "Contact cleared");
    setEditing(false);
  };
  const clear = () => {
    setContact(b.id, {});
    log("archivist", `Your contact for ${b.name} was removed.`);
    setEditing(false);
  };

  if (editing)
    return (
      <form
        className="my-1.5 rounded-lg border border-line bg-panel-2 p-2"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setEditing(false))}
        data-testid="contact-form"
      >
        <label className="block text-[10.5px] uppercase tracking-wider text-muted" htmlFor={`owner-${b.id}`}>
          Owner / contact name
        </label>
        <input
          id={`owner-${b.id}`}
          value={owner}
          onChange={(e) => setOwner(e.target.value)}
          autoFocus
          autoComplete="off"
          maxLength={120}
          placeholder="e.g. Maria Alvarez"
          className="mt-0.5 h-8 w-full rounded-md border border-line bg-panel px-2 text-[12.5px] outline-none focus:border-blue/60"
          data-testid="contact-owner-input"
        />
        <label className="mt-2 block text-[10.5px] uppercase tracking-wider text-muted" htmlFor={`email-${b.id}`}>
          Email
        </label>
        <input
          id={`email-${b.id}`}
          type="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setTouched(true)}
          autoComplete="off"
          maxLength={254}
          placeholder="name@business.com"
          aria-invalid={touched && !emailOk}
          className={cn("mt-0.5 h-8 w-full rounded-md border bg-panel px-2 text-[12.5px] outline-none", touched && !emailOk ? "border-danger ring-2 ring-danger/25" : "border-line focus:border-blue/60")}
          data-testid="contact-email-input"
        />
        {touched && !emailOk && <p className="mt-1 text-[11px] text-danger">Enter a full email address, like name@business.com.</p>}
        <p className="mt-1.5 text-[10.5px] text-muted">Only add details you got from the business itself or a source you trust. Stored with your notes.</p>
        <div className="mt-2 flex gap-1.5">
          <Button size="sm" type="submit" data-testid="contact-save">
            <Check2 /> Save
          </Button>
          <Button size="sm" variant="ghost" type="button" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          {b.contactSource === "you" && (
            <Button size="sm" variant="ghost" type="button" className="ml-auto text-danger" onClick={clear} data-testid="contact-clear">
              <Trash2 /> Remove
            </Button>
          )}
        </div>
      </form>
    );

  return (
    <div data-testid="contact-facts">
      <Fact icon={<UserRound />} label="Owner / contact" value={b.ownerName} missing="Not listed" testid="detail-owner" />
      <Fact
        icon={<Mail />}
        label="Email"
        value={b.email ? <span className="break-all">{b.email}</span> : undefined}
        missing="Not listed"
        testid="detail-email"
      />
      <div className="flex items-center gap-2 pb-1 pl-[22px]">
        <span className={cn("text-[10.5px]", b.contactSource === "you" ? "text-purple" : "text-muted")}>{sourceNote}</span>
        <button type="button" onClick={open} className="ml-auto flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] text-blue hover:bg-blue/10" data-testid="contact-edit">
          <Pencil className="size-3" /> {has ? "Edit" : "Add owner & email"}
        </button>
      </div>
    </div>
  );
}

function statusLabel(s: string) {
  return s === "OPERATIONAL" ? "Operational" : s === "CLOSED_TEMPORARILY" ? "Temporarily closed" : s === "CLOSED_PERMANENTLY" ? "Permanently closed" : "Unknown";
}

function ManualAssessment({ id, value }: { id: string; value?: { delta: number; reason: string } }) {
  const [reason, setReason] = useState(value?.reason ?? "");
  const delta = value?.delta ?? 0;
  const setDelta = (d: number) => set((s) => ({ assessments: { ...s.assessments, [id]: { delta: Math.max(-30, Math.min(30, d)), reason } } }));
  return (
    <div className="mt-3 rounded-lg border border-line bg-panel-2 p-2">
      <div className="mb-1 text-[11px] text-muted">Your assessment (e.g. after viewing their site)</div>
      <div className="flex items-center gap-1.5">
        <Button size="icon-sm" variant="secondary" onClick={() => setDelta(delta - 5)} aria-label="Lower score">
          <Minus />
        </Button>
        <span className="tabular w-8 text-center text-[13px]">{delta > 0 ? `+${delta}` : delta}</span>
        <Button size="icon-sm" variant="secondary" onClick={() => setDelta(delta + 5)} aria-label="Raise score">
          <Plus />
        </Button>
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          onBlur={() => delta && setDelta(delta)}
          placeholder="Reason"
          className="h-7 min-w-0 flex-1 rounded-md border border-line bg-panel px-2 text-[12px] outline-none"
          aria-label="Assessment reason"
        />
      </div>
    </div>
  );
}

function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border-t border-line px-3 py-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function SourceTag({ demo }: { demo: boolean }) {
  return demo ? <Badge variant="demo">synthetic</Badge> : <Badge variant="blue">Google Places</Badge>;
}

function Fact({ icon, label, value, missing, testid }: { icon: React.ReactNode; label: string; value?: React.ReactNode; missing?: string; testid?: string }) {
  return (
    <div data-testid={testid} className="flex gap-2 py-1 text-[12.5px] [&>svg]:mt-0.5 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-muted">
      {icon}
      <div className="min-w-0">
        <div className="text-[10.5px] uppercase tracking-wider text-muted">{label}</div>
        <div className={cn(!value && "italic text-muted")}>{value ?? missing ?? "Not available"}</div>
      </div>
    </div>
  );
}

function ActionLink({ href, icon, label, disabled, hint, testid }: { href?: string; icon: React.ReactNode; label: string; disabled?: boolean; hint?: string; testid?: string }) {
  if (disabled || !href)
    return (
      <Button size="sm" variant="secondary" disabled title={hint} data-testid={testid}>
        {icon} {label}
      </Button>
    );
  const local = href.startsWith("tel:") || href.startsWith("mailto:");
  return (
    <Button size="sm" variant="secondary" asChild>
      <a href={href} target={local ? undefined : "_blank"} rel="noopener noreferrer nofollow" data-testid={testid}>
        {icon} {label} {!local && <ExternalLink className="!size-3 opacity-60" />}
      </a>
    </Button>
  );
}

function Check({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("size-1.5 rounded-full", ok ? "bg-radar" : "bg-amber")} />
      {label}
    </span>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mt-2">
      <div className="text-[11px] text-muted">{title}</div>
      <ul className="list-disc pl-4 text-[12.5px]">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  );
}
