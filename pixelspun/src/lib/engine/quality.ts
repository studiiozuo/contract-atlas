// Quality Inspector scoring over the video-service /inspect report plus text checks.
import type { Caption } from "../db/types";

export interface InspectReport {
  width: number; height: number; duration: number; has_audio: boolean;
  audio: { mean_db: number | null; max_db: number | null; clipping: boolean };
  black_frames: { start: number; end: number; duration: number }[]; black_ratio: number;
  decode_errors: string[]; integrity_ok: boolean; average_hash: string | null; subtitles_within_duration: boolean;
  checks: Record<string, boolean>;
}
export interface QualityInput {
  inspect: InspectReport; captions: Caption[]; clipStart: number; publishCaption: string;
  requiredHashtags: string[]; requiredDisclosure: string; requiredBranding: string; hookText: string; ctaText: string;
  transcriptText: string; otherHashes: string[]; minScore: number; expected: { width: number; height: number; min: number; max: number };
}
export const MISSPELLINGS: Record<string, string> = {
  teh: "the", recieve: "receive", definately: "definitely", alot: "a lot", seperate: "separate", occured: "occurred", untill: "until",
  wich: "which", thier: "their", becuase: "because", beleive: "believe", tommorow: "tomorrow", wierd: "weird", acheive: "achieve",
  goverment: "government", enviroment: "environment", succesful: "successful", accross: "across", existance: "existence", truely: "truly",
};
export function hamming(a: string, b: string) {
  if (a.length !== b.length) return 64;
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) { d += x & 1; x >>= 1; }
  }
  return d;
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter(Boolean);

export function evaluateQuality(q: QualityInput) {
  const issues: string[] = [];
  const i = q.inspect;
  const checks: Record<string, boolean> = {
    resolution: i.width === q.expected.width && i.height === q.expected.height,
    duration: i.duration >= q.expected.min && i.duration <= q.expected.max,
    audio_clipping: !i.audio.clipping,
    black_frames: i.black_ratio < 0.1,
    integrity: i.integrity_ok,
    subtitle_timing: i.subtitles_within_duration,
  };
  if (!checks.resolution) issues.push(`Resolution ${i.width}x${i.height}, expected ${q.expected.width}x${q.expected.height}.`);
  if (!checks.duration) issues.push(`Duration ${i.duration.toFixed(1)}s outside ${q.expected.min}–${q.expected.max}s.`);
  if (!checks.audio_clipping) issues.push(`Audio clipping (peak ${i.audio.max_db} dB).`);
  if (!checks.black_frames) issues.push(`${Math.round(i.black_ratio * 100)}% black frames.`);
  if (!checks.integrity) issues.push(`Export integrity errors: ${i.decode_errors.slice(0, 2).join("; ")}`);
  if (!checks.subtitle_timing) issues.push("Subtitles run past the end of the clip.");

  const allText = [...q.captions.map((c) => c.text), q.hookText, q.ctaText, q.publishCaption].join(" ");
  const typos = norm(allText).filter((w) => MISSPELLINGS[w]);
  checks.caption_spelling = typos.length === 0;
  if (typos.length) issues.push(`Spelling: ${[...new Set(typos)].map((w) => `${w}→${MISSPELLINGS[w]}`).join(", ")}`);

  const cap = q.publishCaption.toLowerCase();
  const missingTags = q.requiredHashtags.map((h) => (h.startsWith("#") ? h : `#${h}`).toLowerCase()).filter((h) => !cap.includes(h));
  checks.required_hashtags = missingTags.length === 0;
  if (missingTags.length) issues.push(`Caption missing required hashtags: ${missingTags.join(" ")}`);
  checks.required_disclosure = !q.requiredDisclosure || cap.includes(q.requiredDisclosure.toLowerCase());
  if (!checks.required_disclosure) issues.push(`Caption missing required disclosure "${q.requiredDisclosure}".`);
  checks.required_branding = !q.requiredBranding || `${cap} ${q.hookText} ${q.ctaText}`.toLowerCase().includes(q.requiredBranding.toLowerCase());
  if (!checks.required_branding) issues.push(`Required branding "${q.requiredBranding}" not present in caption or overlays.`);

  // Context accuracy: burned-in captions must be words actually spoken in the source transcript.
  const spoken = new Set(norm(q.transcriptText));
  const capWords = norm(q.captions.map((c) => c.text).join(" "));
  const foreign = capWords.filter((w) => !spoken.has(w));
  checks.context_accuracy = capWords.length === 0 || foreign.length / capWords.length <= 0.1;
  if (!checks.context_accuracy) issues.push(`Captions contain words not in the transcript (${[...new Set(foreign)].slice(0, 6).join(", ")}) — possible misquote.`);

  const dup = i.average_hash ? q.otherHashes.find((h) => hamming(h, i.average_hash!) <= 4) : undefined;
  checks.duplicate_content = !dup;
  if (dup) issues.push("Visually near-identical to an earlier render (perceptual hash) — duplicate content.");

  const weights: Record<string, number> = { resolution: 15, duration: 10, audio_clipping: 10, black_frames: 10, integrity: 15, subtitle_timing: 8, caption_spelling: 5, required_hashtags: 7, required_disclosure: 8, required_branding: 4, context_accuracy: 5, duplicate_content: 3 };
  const tw = Object.values(weights).reduce((a, b) => a + b, 0);
  const score = Math.round((Object.entries(weights).reduce((a, [k, w]) => a + (checks[k] ? w : 0), 0) / tw) * 100);
  // Hard failures block regardless of score
  const hard = !checks.integrity || !checks.resolution || !checks.required_disclosure || !checks.context_accuracy || !checks.duplicate_content;
  return { score, passed: !hard && score >= q.minScore, checks, issues };
}
