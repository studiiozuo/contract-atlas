// Viral Strategist — deterministic, explainable candidate scoring over REAL transcript text.
// Titles/captions are verbatim excerpts (never invented quotes).
import type { Campaign } from "../db/types";

export interface TSeg { start: number; end: number; text: string }
export interface Candidate {
  start: number; end: number; excerpt: string; score: number;
  breakdown: Record<string, number>; title: string; caption: string; hashtags: string[]; notes: string;
}
export const VIRAL_WEIGHTS = { hook: 18, emotion: 12, clarity: 12, standalone: 14, curiosity: 10, shareability: 8, payoff: 10, visual: 6, relevance: 10 } as const;

const HOOK = /\b(never|nobody|secret|why|how|mistake|truth|biggest|worst|best|stop|actually|crazy|insane|wrong|million|thousand|first time|you)\b/i;
const EMO = /\b(love|hate|scared|afraid|cried|angry|amazing|incredible|unbelievable|shocked|proud|insane|crazy|terrified|happy|devastated|wow|honestly)\b/gi;
const FILLER = /\b(um+|uh+|erm|you know|i mean|kind of|sort of|like,)\b/gi;
const DANGLING = /^(and|but|so|because|which|then|also|or|he|she|they|it|that|this|those|these)\b/i;
const CURIOSITY = /(\?|here's|the reason|what happened|turns out|guess what|no one tells you|the thing is|let me tell you)/gi;
const SHARE = /\b(\d+|tip|lesson|rule|step|you should|you need|don't|never do|always)\b/gi;
const PAYOFF = /(that's why|so the lesson|turns out|and that's|which means|the answer|in the end|that changed)/i;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const count = (re: RegExp, s: string) => (s.match(re) ?? []).length;
const words = (s: string) => s.split(/\s+/).filter(Boolean);

export function scoreWindow(text: string, durationS: number, sceneCuts: number, campaign?: Pick<Campaign, "name" | "advertiser" | "content_requirements" | "required_hashtags"> | null) {
  const w = words(text);
  const firstThree = words(text).slice(0, Math.max(6, Math.round(2.5 * 3))).join(" ");
  const wps = w.length / Math.max(1, durationS);
  const relevanceTerms = campaign ? `${campaign.name} ${campaign.advertiser} ${campaign.content_requirements} ${campaign.required_hashtags.join(" ")}`.toLowerCase().replace(/#/g, "").split(/\W+/).filter((t) => t.length > 3) : [];
  const lower = text.toLowerCase();
  const rel = relevanceTerms.length ? relevanceTerms.filter((t) => lower.includes(t)).length / Math.min(relevanceTerms.length, 5) : 0.5;
  const parts: Record<keyof typeof VIRAL_WEIGHTS, number> = {
    hook: clamp((HOOK.test(firstThree) ? 0.6 : 0.2) + (/\?/.test(firstThree) ? 0.3 : 0) + (/\d/.test(firstThree) ? 0.1 : 0)),
    emotion: clamp(count(EMO, text) / 3 + count(/!/g, text) * 0.1),
    clarity: clamp(1 - Math.abs(wps - 2.6) / 2.6 - count(FILLER, text) / Math.max(10, w.length) * 4),
    standalone: clamp((DANGLING.test(text.trim()) ? 0.3 : 0.9) + (/[.!?]["')]?$/.test(text.trim()) ? 0.1 : -0.2)),
    curiosity: clamp(count(CURIOSITY, text) / 2),
    shareability: clamp(count(SHARE, text) / 4),
    payoff: clamp((PAYOFF.test(text) ? 0.7 : 0.3) + (/[.!]["')]?$/.test(text.trim()) ? 0.3 : 0)),
    visual: sceneCuts < 0 ? 0.5 : clamp(0.3 + (sceneCuts / Math.max(1, durationS / 60)) / 10),
    relevance: clamp(rel),
  };
  const total = (Object.keys(VIRAL_WEIGHTS) as (keyof typeof VIRAL_WEIGHTS)[]).reduce((a, k) => a + parts[k] * VIRAL_WEIGHTS[k], 0);
  return { score: Math.round(total), breakdown: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, Math.round(v * 100)])) };
}

function strongestSentence(text: string) {
  const sentences = text.match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter((s) => words(s).length >= 3) ?? [text];
  let best = sentences[0];
  let bestScore = -1;
  for (const s of sentences) {
    const sc = (HOOK.test(s) ? 2 : 0) + count(EMO, s) + (/\?/.test(s) ? 1 : 0) - Math.abs(words(s).length - 9) / 10;
    if (sc > bestScore) { best = s; bestScore = sc; }
  }
  return best;
}
export function truncate(s: string, n: number) {
  return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…";
}

export function generateCandidates(segs: TSeg[], opts: { campaign?: Campaign | null; scenes?: number[] | null; minLen?: number; maxLen?: number; max?: number; disclosure?: string } = {}): Candidate[] {
  const minLen = opts.minLen ?? 15;
  const maxLen = opts.maxLen ?? 60;
  const scenes = opts.scenes ?? null;
  const windows: Candidate[] = [];
  for (let i = 0; i < segs.length; i++) {
    // start on a sentence start
    if (i > 0 && !/[.!?]["')]?$/.test(segs[i - 1].text.trim())) continue;
    let text = "";
    for (let j = i; j < segs.length; j++) {
      const dur = segs[j].end - segs[i].start;
      if (dur > maxLen) break;
      text = (text + " " + segs[j].text).trim();
      if (dur < minLen) continue;
      if (!/[.!?]["')]?$/.test(segs[j].text.trim())) continue; // end on a sentence end
      const start = segs[i].start;
      const end = segs[j].end;
      const cuts = scenes ? scenes.filter((s) => s > start && s < end).length : -1;
      const { score, breakdown } = scoreWindow(text, end - start, cuts, opts.campaign);
      const tags = [...new Set([...(opts.campaign?.required_hashtags ?? [])].map((h) => (h.startsWith("#") ? h : `#${h}`)))];
      const quote = truncate(strongestSentence(text), 110);
      const caption = composeCaption(`“${quote}”`, opts.disclosure || opts.campaign?.required_disclosure || "", tags);
      windows.push({
        start, end, excerpt: text, score, breakdown,
        title: truncate(strongestSentence(text).replace(/[.!]+$/, ""), 60), caption, hashtags: tags,
        notes: [
          `Cut ${start.toFixed(2)}s → ${end.toFixed(2)}s on sentence boundaries (${(end - start).toFixed(1)}s).`,
          breakdown.hook < 50 ? "Weak opening — consider a hook overlay that paraphrases what is said (no new claims)." : "Strong opening line; keep the first 3 seconds untouched.",
          cuts > 2 ? "Multiple scene changes — keep blur-background crop to avoid jumpy reframing." : "Few scene changes — face/center crop works.",
        ].join(" "),
      });
    }
  }
  // pick the best non-overlapping windows
  windows.sort((a, b) => b.score - a.score || a.start - b.start);
  const chosen: Candidate[] = [];
  for (const c of windows) {
    if (chosen.length >= (opts.max ?? 8)) break;
    if (chosen.some((x) => c.start < x.end && x.start < c.end)) continue;
    chosen.push(c);
  }
  return chosen;
}

/** captions for a clip: transcript segments (verbatim) inside [start,end], split into ≤ 7-word cues */
export function captionsFor(segs: (TSeg & { words?: { start: number; end: number; word: string }[] })[], start: number, end: number) {
  const out: { start: number; end: number; text: string; emphasis: string[] }[] = [];
  for (const s of segs) {
    if (s.end <= start || s.start >= end) continue;
    const ws = s.words?.length ? s.words : words(s.text).map((w, i, arr) => ({ word: w, start: s.start + ((s.end - s.start) * i) / arr.length, end: s.start + ((s.end - s.start) * (i + 1)) / arr.length }));
    for (let i = 0; i < ws.length; i += 7) {
      const chunk = ws.slice(i, i + 7).filter((w) => w.end > start && w.start < end);
      if (!chunk.length) continue;
      const text = chunk.map((w) => w.word).join(" ");
      const emphasis = chunk.map((w) => w.word.replace(/[^\w']/g, "")).filter((w) => HOOK.test(w) || /^\d/.test(w) || (EMO.lastIndex = 0, EMO.test(w)));
      out.push({ start: +Math.max(start, chunk[0].start).toFixed(3), end: +Math.min(end, chunk[chunk.length - 1].end).toFixed(3), text, emphasis });
    }
  }
  return out;
}

/** quote / disclosure / hashtags, with hashtags already present in the disclosure (e.g. "#ad") not repeated */
export function composeCaption(quote: string, disclosure: string, tags: string[]) {
  const inDisclosure = new Set((disclosure.toLowerCase().match(/#\w+/g) ?? []));
  const rest = [...new Set(tags.map((t) => t.toLowerCase()))].filter((t) => !inDisclosure.has(t));
  return [quote, disclosure.trim(), rest.join(" ")].filter(Boolean).join("\n\n");
}
