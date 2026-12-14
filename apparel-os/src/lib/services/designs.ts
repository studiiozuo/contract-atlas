import "server-only";
import { z } from "zod";
import { db, newId, now } from "../db";
import type { ArtStyle, Design, DesignApproval, DesignConcept, DesignStatus, DesignVersion, Placement, QcReport, Trend, Collection } from "../types";
import { enqueue, createBatch, PermanentError, registerHandler, type TaskCtx } from "../agents/queue";
import { emit, notify, audit } from "./events";
import { canSpendAi, designsGeneratedToday, recordExpense } from "./budget";
import { getSettings } from "./settings";
import { areaFor, getGarment } from "./catalog";
import { aiConfigured, structured, GUARDRAILS } from "../ai/claude";
import { generateConcepts, reviseConcept, categoryStyle } from "../engine/concepts";
import { MOTIFS, STYLE_INFO, renderSvg } from "../art/engine";
import { rasterize } from "../art/render";
import { garmentMockupSvg } from "../art/mockup";
import { putAsset, readAsset, getAsset } from "../storage";
import { alphaStats, decodeRgba, isPng, pngInfo, withDpi } from "../png";
import { runQc, ruleSpelling, textLines } from "../engine/qc";
import { screenText } from "../engine/ip";
import { contribution } from "../engine/finance";
import { links } from "../links";
import { revokeDesignTokens } from "../tokens";

const STYLES = Object.keys(STYLE_INFO) as ArtStyle[];
const actorLabel = (a: string) => a;

export async function setStatus(designId: string, status: DesignStatus, patch: Partial<Design> = {}) {
  const d = await db.get<Design>("designs", designId);
  if (!d) throw new PermanentError(`Design ${designId} not found`);
  const next = { ...d, ...patch, status, updatedAt: now() };
  await db.upsert("designs", next);
  return next;
}
async function getVersion(id: string) {
  const v = await db.get<DesignVersion>("design_versions", id);
  if (!v) throw new PermanentError(`Version ${id} not found`);
  return v;
}
export async function versionsOf(designId: string) {
  return (await db.list<DesignVersion>("design_versions")).filter((v) => v.designId === designId).sort((a, b) => a.number - b.number);
}

// ───────────────────────────────────────────────────────────── create
export interface GenerateRequest {
  count: number;
  category?: string;
  collectionId?: string;
  trendId?: string;
  style?: ArtStyle;
  garmentId?: string;
  placement?: Placement;
  prompt?: string;
  headline?: string;
  actor: string;
}
export async function createDesigns(req: GenerateRequest) {
  const settings = await getSettings();
  const today = await designsGeneratedToday();
  const room = Math.max(0, settings.budgets.designsPerDay - today);
  const count = Math.min(Math.max(1, Math.floor(req.count)), 100, room);
  if (count === 0) throw new PermanentError(`Daily design limit reached (${settings.budgets.designsPerDay}/day). Raise it in Settings → Budgets.`);
  const trend = req.trendId ? await db.get<Trend>("trends", req.trendId) : null;
  const collection = req.collectionId ? await db.get<Collection>("collections", req.collectionId) : null;
  const category = req.category ?? collection?.category ?? trend?.category ?? "Premium typography";
  const garment = await getGarment(req.garmentId ?? settings.defaultGarmentId);
  const garmentHex = garment.colors[0]?.hex ?? "#1C1C1E";
  const existingNames = (await db.list<Design>("designs")).filter((x) => x.status !== "rejected").map((x) => x.name);
  const concepts = generateConcepts({ category, count, seed: Date.now() % 2 ** 31, avoid: existingNames, style: req.style, palette: collection?.palette.colors, keywords: trend?.keywords, placement: req.placement, garmentHex: collection ? garmentHex : undefined });
  const batch = await createBatch(`Generate ${count} × ${category}`, "design.generate", req.actor);
  const econ = economicsFor(garment.baseCost, garment.shippingCost, settings.finance.retailPrice, settings.finance.feesPct, garment.verified);
  const created: Design[] = [];
  for (const c of concepts) {
    if (req.headline) c.headline = req.headline;
    const id = newId("dsn_");
    const v: DesignVersion = { id: newId("ver_"), designId: id, number: 1, createdAt: now(), concept: c, mockups: {}, status: "queued", locked: false, source: "procedural" };
    const d: Design = {
      id, name: c.headline, status: "queued", collectionId: collection?.id, trendId: trend?.id, garmentId: garment.id, currentVersionId: v.id, versionCount: 1,
      trendScore: trend?.total, ipStatus: "pending", economics: econ, tags: [category, ...(trend?.keywords ?? []).slice(0, 4)],
      prompt: req.prompt ?? `${STYLE_INFO[c.style].label} graphic for "${category}"${trend ? ` — trend: ${trend.title}` : ""}`, createdAt: now(), updatedAt: now(), createdBy: req.actor,
    };
    await db.upsert("design_versions", v);
    await db.upsert("designs", d);
    const t = await enqueue("design.generate", { designId: id, versionId: v.id }, { batchId: batch.id, entity: { kind: "design", id }, label: `Generate "${c.headline}"`, idempotencyKey: `gen:${v.id}` });
    batch.taskIds.push(t.id);
    created.push(d);
  }
  await db.upsert("batches", batch);
  await emit({ agentId: "design_studio", type: "design.batch_started", level: "info", message: `Design generation started: ${count} × ${category}`, href: "/studio" });
  return { batch, designs: created, skipped: req.count - count };
}

export function economicsFor(production: number, shipping: number, retail: number, feesPct: number, verified: boolean) {
  return { productionCost: production, shippingCost: shipping, retailPrice: retail, feesPct, contribution: contribution(retail, production, shipping, feesPct), costVerified: verified };
}

// ───────────────────────────────────────────────────────────── AI concept (optional)
const ConceptSchema = z.object({
  name: z.string().describe("Short product name, 2-5 words"),
  headline: z.string().describe("Main text printed on the shirt, max 24 chars, original"),
  subline: z.string().describe("Secondary line, max 34 chars"),
  tagline: z.string().describe("Small supporting line, max 34 chars"),
  year: z.string().describe("A 4-digit year or 2-digit number used as a graphic element"),
  style: z.enum(STYLES as [ArtStyle, ...ArtStyle[]]),
  palette: z.array(z.string().describe("hex colour like #F2E8D5")).describe("3 ink colours; first is the main ink"),
  motif: z.enum(MOTIFS as unknown as [string, ...string[]]),
  distress: z.number().describe("0 to 0.8 amount of vintage distress"),
  rationale: z.string().describe("One sentence on why this sells to the target customer"),
});
async function aiConcept(d: Design, base: DesignConcept, instruction: string | undefined, ctx: TaskCtx): Promise<{ concept: DesignConcept; name?: string; note: string } | null> {
  if (!aiConfigured()) return null;
  const budget = await canSpendAi("design_studio");
  if (!budget.ok) return null;
  const { data, usage } = await structured({
    system: `You are the senior creative director of an original streetwear graphic-tee label. You write concepts that a procedural vector engine renders. ${GUARDRAILS}`,
    prompt: `${instruction ? `Revise this design per the operator's instruction.\nInstruction: ${instruction}\n` : "Create one commercially appealing original T-shirt concept.\n"}Brief: ${d.prompt}\nTags: ${d.tags.join(", ")}\nCurrent concept JSON: ${JSON.stringify(base)}\nGarment colour: ${base.targetGarmentColor}. Ink colours must contrast with it. Keep text short and legible.`,
    schema: ConceptSchema,
    effort: "low",
    maxTokens: 4000,
  });
  ctx.cost(usage.costUsd);
  await recordExpense({ category: "ai", amountUsd: usage.costUsd, agentId: "design_studio", jobId: ctx.task.id, note: `Concept for ${d.id}` });
  const hex = (s: string) => /^#[0-9a-f]{6}$/i.test(s);
  const palette = data.palette.filter(hex).slice(0, 3);
  return {
    name: data.name,
    note: data.rationale,
    concept: {
      ...base,
      headline: data.headline.slice(0, 28),
      subline: data.subline.slice(0, 40),
      tagline: data.tagline.slice(0, 40),
      year: data.year.slice(0, 4),
      style: data.style,
      palette: palette.length >= 2 ? palette : base.palette,
      motif: data.motif,
      distress: Math.max(0, Math.min(0.8, data.distress)),
      notes: data.rationale,
    },
  };
}

// ───────────────────────────────────────────────────────────── generate (agent 04)
registerHandler("design.generate", async (input, ctx) => {
  const { designId, versionId, instruction } = input as { designId: string; versionId: string; instruction?: string };
  if (!designId || !versionId) {
    // Assigned from the Agent Control Center without a design: start a new generation batch instead.
    const i = input as { count?: number; category?: string; prompt?: string };
    const r = await createDesigns({ count: Math.min(Number(i.count) || 1, 20), category: i.category, prompt: i.prompt, actor: "AI Graphic Design Studio" });
    return { batchId: r.batch.id, created: r.designs.length, skipped: r.skipped };
  }
  let d = await setStatus(designId, "generating");
  let v = await getVersion(versionId);
  await ctx.progress(1, 4, "Writing concept");
  const ai = await aiConcept(d, v.concept, instruction, ctx).catch((e) => {
    void emit({ agentId: "design_studio", type: "design.ai_skipped", level: "warn", message: `Claude concept failed, using rule engine: ${e instanceof Error ? e.message : e}`, entity: { kind: "design", id: designId } });
    return null;
  });
  if (ai) {
    v = { ...v, concept: ai.concept, source: "ai_concept" };
    if (v.number === 1 && ai.name) d = await setStatus(designId, "generating", { name: ai.name });
  }
  const ip = screenText(v.concept.headline, v.concept.subline, v.concept.tagline);
  if (ip.status === "flagged") await emit({ agentId: "design_studio", type: "design.ip_flag", level: "warn", message: `IP terms in concept: ${ip.hits.join(", ")}`, entity: { kind: "design", id: designId }, href: links.design(designId) });
  await ctx.progress(2, 4, "Rendering artwork");
  const garment = await getGarment(d.garmentId);
  const area = areaFor(garment, v.concept.placement);
  const w = Math.round(area.widthIn * area.dpi), h = Math.round(area.heightIn * area.dpi);
  v = { ...v, status: "rendering" };
  await db.upsert("design_versions", v);
  const png = rasterize(renderSvg(v.concept, w, h), { dpi: area.dpi });
  await ctx.progress(3, 4, "Storing print file");
  const asset = await putAsset(png, { kind: "artwork", label: `${d.name} v${v.number} — ${area.placement} ${area.widthIn}×${area.heightIn}in`, mime: "image/png", width: w, height: h, dpi: area.dpi, designId, versionId, source: v.source === "ai_concept" ? "claude-concept + procedural-engine" : "procedural-engine" });
  v = { ...v, artworkAssetId: asset.id, artworkSha256: asset.sha256, status: "ready" };
  await db.upsert("design_versions", v);
  await setStatus(designId, "processing", { currentVersionId: v.id });
  await emit({ agentId: "design_studio", taskId: ctx.task.id, type: "design.artwork_completed", level: "success", message: `Artwork completed: "${d.name}" v${v.number} (${w}×${h}px @ ${area.dpi} DPI)`, entity: { kind: "design", id: designId }, href: links.design(designId) });
  await enqueue("design.qc", { designId, versionId }, { entity: { kind: "design", id: designId }, label: `QC "${d.name}" v${v.number}`, idempotencyKey: `qc:${versionId}`, batchId: ctx.task.batchId });
  await ctx.progress(4, 4, "Sent to quality control");
  return { assetId: asset.id, width: w, height: h };
});

// ───────────────────────────────────────────────────────────── QC (agent 05)
const SpellSchema = z.object({ ok: z.boolean(), issues: z.array(z.string()) });
registerHandler("design.qc", async (input, ctx) => {
  const { designId, versionId } = input as { designId: string; versionId: string };
  const d = await setStatus(designId, "quality_review");
  const v = await getVersion(versionId);
  if (!v.artworkAssetId) throw new PermanentError("Version has no artwork");
  const asset = await getAsset(v.artworkAssetId);
  if (!asset) throw new PermanentError("Artwork asset missing");
  await ctx.progress(1, 3, "Decoding print file");
  const bytes = await readAsset(asset);
  const info = pngInfo(bytes);
  const { rgba, width, height } = decodeRgba(bytes);
  const alpha = alphaStats(rgba, width, height, 4);
  const garment = await getGarment(d.garmentId);
  const area = areaFor(garment, v.concept.placement);
  await ctx.progress(2, 3, "Screening text, IP and duplicates");
  const ip = screenText(...textLines(v.concept), d.name);
  const others = (await db.list<Design>("designs")).filter((x) => x.id !== designId && x.status !== "rejected");
  const otherVersions = await db.list<DesignVersion>("design_versions");
  const dup =
    otherVersions.find((ov) => ov.designId !== designId && ov.artworkSha256 && ov.artworkSha256 === v.artworkSha256)?.designId ??
    others.find((o) => {
      const ov = otherVersions.find((x) => x.id === o.currentVersionId);
      return ov && ov.concept.headline.toLowerCase() === v.concept.headline.toLowerCase() && ov.concept.style === v.concept.style && ov.concept.subline === v.concept.subline;
    })?.id;
  let spelling: { ok: boolean; issues: string[]; method: "ai" | "rules" } = ruleSpelling(textLines(v.concept));
  if (aiConfigured() && (await canSpendAi("quality_control")).ok && textLines(v.concept).length) {
    try {
      const { data, usage } = await structured({ system: "You proofread short T-shirt text. Report only real spelling/grammar errors; stylised slang and invented brand-like names are fine.", prompt: `Lines:\n${textLines(v.concept).map((l) => `- ${l}`).join("\n")}`, schema: SpellSchema, effort: "low", maxTokens: 1500 });
      ctx.cost(usage.costUsd);
      await recordExpense({ category: "ai", amountUsd: usage.costUsd, agentId: "quality_control", jobId: ctx.task.id, note: `Proofread ${designId}` });
      spelling = { ...data, method: "ai" };
    } catch {
      /* keep rule result */
    }
  }
  const qc: QcReport = runQc({ info, alpha, area, concept: v.concept, garmentHex: v.concept.targetGarmentColor, ip, duplicateOf: dup, spelling });
  await db.upsert("design_versions", { ...v, qc });
  const failedMandatory = qc.checks.filter((c) => c.mandatory && !c.passed && c.id !== "ip");
  await ctx.progress(3, 3, qc.passed ? "Passed" : "Failed");
  if (failedMandatory.length) {
    await setStatus(designId, "rejected", { qualityScore: qc.score, ipStatus: ip.status, revisionNote: `Auto-rejected by QC: ${failedMandatory.map((c) => c.label).join(", ")}` });
    await emit({ agentId: "quality_control", taskId: ctx.task.id, type: "qc.failed", level: "error", message: `QC failed "${d.name}": ${failedMandatory.map((c) => `${c.label} (${c.detail})`).join("; ")}`, entity: { kind: "design", id: designId }, href: links.design(designId) });
    return { passed: false, score: qc.score };
  }
  await setStatus(designId, "quality_review", { qualityScore: qc.score, ipStatus: ip.status });
  await emit({ agentId: "quality_control", taskId: ctx.task.id, type: "qc.passed", level: ip.status === "flagged" ? "warn" : "success", message: `Quality check ${ip.status === "flagged" ? "passed with IP flag" : "passed"}: "${d.name}" scored ${qc.score}/100`, entity: { kind: "design", id: designId }, href: links.design(designId) });
  await enqueue("design.mockups", { designId, versionId }, { entity: { kind: "design", id: designId }, label: `Mockups "${d.name}" v${v.number}`, idempotencyKey: `mock:${versionId}`, batchId: ctx.task.batchId });
  return { passed: true, score: qc.score };
});

// ───────────────────────────────────────────────────────────── mockups (agent 06)
registerHandler("design.mockups", async (input, ctx) => {
  const { designId, versionId } = input as { designId: string; versionId: string };
  const d = (await db.get<Design>("designs", designId))!;
  const v = await getVersion(versionId);
  const garment = await getGarment(d.garmentId);
  const area = areaFor(garment, v.concept.placement);
  const artSide: "front" | "back" = v.concept.placement === "back" ? "back" : "front";
  const garmentHex = garment.colors.reduce((best, c) => (Math.abs(lum(c.hex) - lum(v.concept.targetGarmentColor)) < Math.abs(lum(best.hex) - lum(v.concept.targetGarmentColor)) ? c : best), garment.colors[0]).hex;
  const meta = (label: string) => ({ kind: "mockup" as const, label, mime: "image/png", designId, versionId, source: "vector-flat-mockup" });
  const render = (o: Parameters<typeof garmentMockupSvg>[0]) => rasterize(garmentMockupSvg(o), { transparent: false });
  const art = { concept: v.concept };
  const steps = 4 + Math.min(4, garment.colors.length);
  let n = 0;
  const mockups: DesignVersion["mockups"] = { colors: {} };
  await ctx.progress(n++, steps, "Front");
  mockups[artSide] = (await putAsset(render({ art, garmentHex, garmentType: garment.garmentType, side: artSide, area, outPx: 1400 }), { ...meta(`${artSide} mockup`), width: 1400 })).id;
  await ctx.progress(n++, steps, "Reverse side");
  const other: "front" | "back" = artSide === "front" ? "back" : "front";
  mockups[other] = (await putAsset(render({ art: {}, garmentHex, garmentType: garment.garmentType, side: other, area, outPx: 1400 }), { ...meta(`${other} (blank)`), width: 1400 })).id;
  await ctx.progress(n++, steps, "Close-up");
  mockups.closeup = (await putAsset(render({ art, garmentHex, garmentType: garment.garmentType, side: artSide, area, outPx: 1200, closeup: true }), { ...meta("Graphic close-up"), width: 1200 })).id;
  await ctx.progress(n++, steps, "White background");
  mockups.flat = (await putAsset(render({ art, garmentHex, garmentType: garment.garmentType, side: artSide, area, outPx: 1400, background: "#FFFFFF" }), { ...meta("White-background product image"), width: 1400 })).id;
  for (const c of garment.colors.slice(0, 4)) {
    await ctx.progress(n++, steps, `Colour ${c.name}`);
    mockups.colors![c.hex] = (await putAsset(render({ art, garmentHex: c.hex, garmentType: garment.garmentType, side: artSide, area, outPx: 700 }), { ...meta(`${c.name} preview`), width: 700 })).id;
  }
  const keep = (await getVersion(versionId)).mockups; // keep imported lifestyle/video assets
  await db.upsert("design_versions", { ...(await getVersion(versionId)), mockups: { ...mockups, lifestyle: keep.lifestyle, videos: keep.videos } });
  const isRevision = v.number > 1;
  await setStatus(designId, "pending_approval");
  await emit({ agentId: "mockup_studio", taskId: ctx.task.id, type: "design.mockups_generated", level: "success", message: `Mockups generated for "${d.name}" v${v.number}`, entity: { kind: "design", id: designId }, href: links.preview(designId) });
  await emit({ agentId: "mockup_studio", type: "design.awaiting_approval", level: "info", message: `Design awaiting approval: "${d.name}" — preview link created`, entity: { kind: "design", id: designId }, href: links.approve(designId) });
  await notify({
    kind: isRevision ? "revision_done" : "approval_required",
    title: isRevision ? `Revision ready: ${d.name} v${v.number}` : `Approval needed: ${d.name}`,
    body: `QC ${(await getVersion(versionId)).qc?.score ?? "—"}/100 · IP ${d.ipStatus}. Review the artwork and mockups.`,
    links: [{ label: "Preview", href: links.preview(designId) }, { label: "Approve", href: links.approve(designId) }, { label: "Versions", href: links.versions(designId) }],
  });
  return { mockups: Object.keys(mockups).length };
});
const lum = (hex: string) => parseInt(hex.slice(1, 3), 16) * 0.2126 + parseInt(hex.slice(3, 5), 16) * 0.7152 + parseInt(hex.slice(5, 7), 16) * 0.0722;

// ───────────────────────────────────────────────────────────── revisions (agent 04)
export async function requestRevision(designId: string, instruction: string, actor: string, via: "session" | "token" = "session", tokenId?: string) {
  const d = await db.get<Design>("designs", designId);
  if (!d) throw new PermanentError("Design not found");
  const versions = await versionsOf(designId);
  const base = versions.find((x) => x.id === d.currentVersionId) ?? versions.at(-1)!;
  await recordDecision(d, base, "revision_requested", actor, via, instruction, tokenId);
  const { concept, changes, variations, addBack } = reviseConcept(base.concept, instruction, Date.now() % 2 ** 31);
  const out: { versionId?: string; variationIds: string[] } = { variationIds: [] };
  if (variations > 0) {
    // N original variations become sibling designs so each can be approved individually
    for (let i = 0; i < variations; i++) {
      const vc = reviseConcept(base.concept, `${instruction} composition`, (Date.now() + i * 7919) % 2 ** 31).concept;
      const id = newId("dsn_");
      const ver: DesignVersion = { id: newId("ver_"), designId: id, number: 1, createdAt: now(), concept: { ...vc, seed: (vc.seed + i * 104729) % 2 ** 31 }, mockups: {}, status: "queued", locked: false, source: "procedural", parentVersionId: base.id, instruction };
      const nd: Design = { ...d, id, name: `${d.name} — Variation ${i + 1}`, status: "queued", currentVersionId: ver.id, approvedVersionId: undefined, versionCount: 1, productId: undefined, ipStatus: "pending", qualityScore: undefined, createdAt: now(), updatedAt: now(), tags: [...d.tags, `variation-of:${d.id}`], createdBy: actor };
      await db.upsert("design_versions", ver);
      await db.upsert("designs", nd);
      await enqueue("design.generate", { designId: id, versionId: ver.id, instruction }, { entity: { kind: "design", id }, label: `Variation ${i + 1} of "${d.name}"` });
      out.variationIds.push(id);
    }
  }
  if (variations === 0 || changes.length > 0) {
    const ver: DesignVersion = { id: newId("ver_"), designId, number: d.versionCount + 1, createdAt: now(), parentVersionId: base.id, instruction, concept, mockups: {}, status: "queued", locked: false, source: "procedural" };
    await db.upsert("design_versions", ver);
    await setStatus(designId, "generating", { currentVersionId: ver.id, versionCount: d.versionCount + 1, revisionNote: changes.join(" · ") });
    await enqueue("design.generate", { designId, versionId: ver.id, instruction }, { entity: { kind: "design", id: designId }, label: `Revise "${d.name}" → v${ver.number}` });
    out.versionId = ver.id;
    if (addBack) {
      // A back print is its own product graphic: create it as a sibling design so it is generated, inspected
      // and approved on its own (a queued version without a task would never render).
      const id = newId("dsn_");
      const backVer: DesignVersion = { id: newId("ver_"), designId: id, number: 1, createdAt: now(), parentVersionId: base.id, instruction, concept: { ...concept, placement: "back", seed: concept.seed + 1 }, mockups: {}, status: "queued", locked: false, source: "procedural" };
      const nd: Design = { ...d, id, name: `${d.name} — Back print`, status: "queued", currentVersionId: backVer.id, approvedVersionId: undefined, versionCount: 1, productId: undefined, ipStatus: "pending", qualityScore: undefined, createdAt: now(), updatedAt: now(), tags: [...d.tags, `back-of:${d.id}`], createdBy: actor };
      await db.upsert("design_versions", backVer);
      await db.upsert("designs", nd);
      await enqueue("design.generate", { designId: id, versionId: backVer.id, instruction }, { entity: { kind: "design", id }, label: `Back print for "${d.name}"` });
      out.variationIds.push(id);
    }
  }
  await emit({ agentId: "design_studio", type: "design.revision_started", level: "info", message: `Revision requested for "${d.name}": ${instruction}`, entity: { kind: "design", id: designId }, href: links.versions(designId) });
  return { ...out, changes };
}

// ───────────────────────────────────────────────────────────── imported artwork
/**
 * Adds externally produced artwork (e.g. a Higgsfield graphic, an illustrator's file) as a NEW version of a design.
 * Nothing is overwritten; the version then goes through the same QC → mockups → human approval path. When
 * IMAGING_SERVICE_URL is configured the file is normalised there (sRGB RGBA, exact print canvas, 300 DPI, never
 * upscaled); otherwise only 8-bit non-interlaced RGBA PNGs are accepted and the DPI metadata is written here.
 */
export async function importArtworkVersion(opts: { designId: string; bytes: Uint8Array; mime: string; source: string; text?: string; actor: string }) {
  const d = await db.get<Design>("designs", opts.designId);
  if (!d) throw new PermanentError("Design not found");
  if (["queued", "generating", "processing", "quality_review", "publishing"].includes(d.status)) throw new PermanentError(`Design is busy (${d.status}) — try again when it is idle`);
  const versions = await versionsOf(d.id);
  const base = versions.find((x) => x.id === d.currentVersionId) ?? versions.at(-1);
  if (!base) throw new PermanentError("Design has no version to base the import on");
  const garment = await getGarment(d.garmentId);
  const area = areaFor(garment, base.concept.placement);
  const w = Math.round(area.widthIn * area.dpi), h = Math.round(area.heightIn * area.dpi);
  let png: Uint8Array;
  let note: string;
  const svc = process.env.IMAGING_SERVICE_URL;
  if (svc) {
    const fd = new FormData();
    fd.append("file", new Blob([opts.bytes as BlobPart], { type: opts.mime }), "artwork");
    fd.append("width", String(w));
    fd.append("height", String(h));
    fd.append("dpi", String(area.dpi));
    const r = await fetch(`${svc.replace(/\/$/, "")}/normalize`, { method: "POST", body: fd, headers: process.env.IMAGING_SERVICE_TOKEN ? { authorization: `Bearer ${process.env.IMAGING_SERVICE_TOKEN}` } : {}, signal: AbortSignal.timeout(120_000) });
    if (!r.ok) throw new PermanentError(`Imaging service: ${r.status} ${(await r.text()).slice(0, 200)}`);
    png = new Uint8Array(await r.arrayBuffer());
    const rep = JSON.parse(r.headers.get("x-normalize-report") ?? "{}") as { undersized?: boolean; colour?: string };
    note = `normalised by imaging service (${rep.colour ?? "sRGB"}${rep.undersized ? "; smaller than print area — not upscaled" : ""})`;
  } else {
    if (opts.mime !== "image/png" || !isPng(opts.bytes)) throw new PermanentError("Upload a PNG (or configure IMAGING_SERVICE_URL to convert JPEG/WebP and other formats)");
    const info = pngInfo(opts.bytes);
    if (info.colorType !== 6 || info.bitDepth !== 8) throw new PermanentError(`Print files must be 8-bit RGBA PNG with transparency (got ${info.bitDepth}-bit, colour type ${info.colorType}). Configure IMAGING_SERVICE_URL to convert automatically.`);
    decodeRgba(opts.bytes); // throws on interlaced / unsupported files
    png = info.dpi === area.dpi ? opts.bytes : withDpi(opts.bytes, area.dpi);
    note = info.dpi === area.dpi ? "accepted as uploaded" : `accepted; DPI metadata set to ${area.dpi} (pixel size unchanged)`;
  }
  const text = (opts.text ?? "").trim().slice(0, 120);
  const ver: DesignVersion = {
    id: newId("ver_"), designId: d.id, number: d.versionCount + 1, createdAt: now(), parentVersionId: base.id,
    instruction: `Imported artwork from ${opts.source}`,
    concept: { ...base.concept, headline: text, subline: undefined, tagline: undefined, year: undefined, notes: `Imported from ${opts.source}. Text on garment as declared by the operator: ${text ? `“${text}”` : "none declared"}.` },
    mockups: {}, status: "rendering", locked: false, source: "imported",
  };
  await db.upsert("design_versions", ver);
  const asset = await putAsset(png, { kind: "artwork", label: `${d.name} v${ver.number} — imported (${opts.source})`, mime: "image/png", width: pngInfo(png).width, height: pngInfo(png).height, dpi: pngInfo(png).dpi ?? undefined, designId: d.id, versionId: ver.id, source: opts.source });
  await db.upsert("design_versions", { ...ver, artworkAssetId: asset.id, artworkSha256: asset.sha256, status: "ready" });
  await setStatus(d.id, "processing", { currentVersionId: ver.id, versionCount: d.versionCount + 1, revisionNote: `Imported artwork (${note})` });
  await audit(actorLabel(opts.actor), "design.artwork_imported", { kind: "design", id: d.id }, `v${ver.number} from ${opts.source}: ${note}`);
  await emit({ agentId: "design_studio", type: "design.artwork_imported", level: "info", message: `Imported artwork for "${d.name}" as v${ver.number} (${note}) — sent to quality control`, entity: { kind: "design", id: d.id }, href: links.versions(d.id) });
  await enqueue("design.qc", { designId: d.id, versionId: ver.id }, { entity: { kind: "design", id: d.id }, label: `QC "${d.name}" v${ver.number} (imported)`, idempotencyKey: `qc:${ver.id}` });
  return { versionId: ver.id, number: ver.number, note };
}

registerHandler("design.revise", async (input) => {
  const { designId, instruction } = input as { designId?: string; instruction?: string };
  if (!designId || !instruction?.trim()) throw new PermanentError('Input needs {"designId": "…", "instruction": "…"}');
  return requestRevision(designId, instruction.trim(), "AI Graphic Design Studio");
});

// ───────────────────────────────────────────────────────────── approvals
async function recordDecision(d: Design, v: DesignVersion, decision: DesignApproval["decision"], actor: string, via: "session" | "token", note?: string, tokenId?: string) {
  const a: DesignApproval = { id: newId("apr_"), designId: d.id, versionId: v.id, decision, note, actor, via, tokenId, artworkSha256: v.artworkSha256, at: now() };
  await db.upsert("design_approvals", a);
  await audit(actorLabel(actor), `design.${decision}`, { kind: "design", id: d.id }, `v${v.number}${note ? ` — ${note}` : ""} (via ${via})`);
  return a;
}

export class ApprovalError extends Error {}

/** Explicit approval of a specific version. Steps 1–8 of the approval workflow. */
export async function approveDesign(opts: { designId: string; versionId: string; actor: string; via: "session" | "token"; tokenId?: string; note?: string; ipOverride?: boolean; isOwner: boolean }) {
  const d = await db.get<Design>("designs", opts.designId);
  if (!d) throw new ApprovalError("Design not found");
  const v = await db.get<DesignVersion>("design_versions", opts.versionId);
  if (!v || v.designId !== d.id) throw new ApprovalError("Version not found");
  if (v.id !== d.currentVersionId) throw new ApprovalError("Only the current version can be approved. Open version history to restore an older version first.");
  if (!["pending_approval", "revision_requested", "rejected"].includes(d.status)) throw new ApprovalError(`Design is "${d.status}" — not awaiting approval`);
  if (v.status !== "ready" || !v.artworkAssetId || !v.qc) throw new ApprovalError("Artwork is not finished processing");
  if (v.qc.checks.some((c) => c.mandatory && !c.passed && c.id !== "ip")) throw new ApprovalError("Mandatory print checks failed — request a revision instead");
  if (v.qc.ip.status === "flagged" && !(opts.ipOverride && opts.isOwner)) throw new ApprovalError(`IP screen flagged: ${v.qc.ip.hits.join(", ")}. Only the owner can approve with an explicit override.`);
  // integrity: the file on disk must be the file that was inspected
  const asset = await getAsset(v.artworkAssetId);
  if (!asset || asset.sha256 !== v.artworkSha256) throw new ApprovalError("Artwork changed after inspection — re-run QC");

  await recordDecision(d, v, "approved", opts.actor, opts.via, opts.ipOverride ? `IP override. ${opts.note ?? ""}` : opts.note, opts.tokenId); // 1
  await db.upsert("design_versions", { ...v, locked: true }); // 2
  await setStatus(d.id, "approved", { approvedVersionId: v.id, revisionNote: undefined }); // 3
  await revokeDesignTokens(d.id);
  await emit({ agentId: "coo", type: "design.approved", level: "success", message: `Design approved: "${d.name}" v${v.number} by ${opts.actor}`, entity: { kind: "design", id: d.id }, href: links.design(d.id) });
  await enqueue("product.prepare", { designId: d.id, versionId: v.id }, { entity: { kind: "design", id: d.id }, idempotencyKey: `prod:${v.id}`, label: `Prepare product "${d.name}"` }); // 4–7 continue in merchandising
  await notify({ kind: "design_ready", title: `Approved: ${d.name}`, body: "Product record, supplier mapping and listing drafts are being prepared. Publishing still needs your explicit action.", links: [{ label: "Design", href: links.design(d.id) }, { label: "Fulfillment queue", href: "/fulfillment" }] }); // 8
  return { ok: true };
}

export async function rejectDesign(opts: { designId: string; actor: string; via: "session" | "token"; tokenId?: string; note?: string }) {
  const d = await db.get<Design>("designs", opts.designId);
  if (!d) throw new ApprovalError("Design not found");
  if (["published", "publishing"].includes(d.status)) throw new ApprovalError("Pause the live listings before rejecting a published design");
  const v = (await db.get<DesignVersion>("design_versions", d.currentVersionId!))!;
  await recordDecision(d, v, "rejected", opts.actor, opts.via, opts.note, opts.tokenId);
  await setStatus(d.id, "rejected", { revisionNote: opts.note });
  await revokeDesignTokens(d.id);
  await emit({ agentId: "coo", type: "design.rejected", level: "warn", message: `Design rejected: "${d.name}"${opts.note ? ` — ${opts.note}` : ""}`, entity: { kind: "design", id: d.id }, href: links.design(d.id) });
  return { ok: true };
}

/** Make an older version current again (creates no new artwork; requires approval again). */
export async function restoreVersion(designId: string, versionId: string, actor: string) {
  const d = await db.get<Design>("designs", designId);
  const v = await db.get<DesignVersion>("design_versions", versionId);
  if (!d || !v || v.designId !== designId || v.status !== "ready") throw new ApprovalError("Version not available");
  await setStatus(designId, v.qc?.passed === false ? "rejected" : "pending_approval", { currentVersionId: versionId });
  await audit(actor, "design.version_restored", { kind: "design", id: designId }, `v${v.number}`);
  return { ok: true };
}

export async function updatePrompt(designId: string, prompt: string, actor: string) {
  const d = await db.get<Design>("designs", designId);
  if (!d) throw new ApprovalError("Design not found");
  await db.upsert("designs", { ...d, prompt, updatedAt: now() });
  await audit(actor, "design.prompt_edited", { kind: "design", id: designId });
}

export async function retryDesign(designId: string, actor: string) {
  const d = await db.get<Design>("designs", designId);
  if (!d?.currentVersionId) throw new ApprovalError("Design not found");
  const v = await getVersion(d.currentVersionId);
  if (v.locked) throw new ApprovalError("Approved versions are locked");
  await db.upsert("design_versions", { ...v, status: "queued", artworkAssetId: undefined, qc: undefined, mockups: {} });
  await setStatus(designId, "queued");
  await enqueue("design.generate", { designId, versionId: v.id }, { entity: { kind: "design", id: designId }, label: `Re-run "${d.name}"` });
  await audit(actor, "design.retry", { kind: "design", id: designId });
}

export { categoryStyle };
