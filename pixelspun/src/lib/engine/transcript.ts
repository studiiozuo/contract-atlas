// Transcript import: SRT, WebVTT or plain text. Plain text gets estimated timings (flagged).
import type { Word } from "../db/types";

export interface Seg { start: number; end: number; text: string; speaker: string | null; words: Word[] }
export interface ParsedTranscript { engine: "uploaded_srt" | "uploaded_vtt" | "manual_text"; segments: Seg[]; timings_estimated: boolean }

function ts(s: string): number {
  const m = s.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/);
  if (!m) throw new Error(`Bad timestamp "${s}"`);
  return (Number(m[1] ?? 0) * 3600) + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, "0")) / 1000;
}

/** spread word timestamps across a segment proportionally to word length (estimated) */
export function estimateWords(text: string, start: number, end: number): Word[] {
  const words = text.split(/\s+/).filter(Boolean);
  const total = words.reduce((a, w) => a + w.length + 1, 0) || 1;
  let t = start;
  return words.map((w) => {
    const d = ((w.length + 1) / total) * (end - start);
    const out = { start: +t.toFixed(3), end: +(t + d).toFixed(3), word: w };
    t += d;
    return out;
  });
}

function speakerOf(text: string): { speaker: string | null; text: string } {
  const m = text.match(/^(?:<v\s+([^>]+)>|([A-Z][\w .'-]{0,30}):\s)/);
  if (!m) return { speaker: null, text: text.replace(/<\/?v[^>]*>/g, "").trim() };
  return { speaker: (m[1] ?? m[2]).trim(), text: text.slice(m[0].length).replace(/<\/?v[^>]*>/g, "").trim() };
}

function parseCues(body: string): Seg[] {
  const blocks = body.replace(/\r/g, "").split(/\n{2,}/);
  const segs: Seg[] = [];
  for (const b of blocks) {
    const lines = b.split("\n").filter((l) => l.trim() !== "");
    const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [a, z] = lines[i].split("-->").map((x) => x.trim().split(/\s+/)[0]);
    const raw = lines.slice(i + 1).join(" ").replace(/<[^v/][^>]*>/g, "").trim();
    if (!raw) continue;
    const { speaker, text } = speakerOf(raw);
    const start = ts(a);
    const end = ts(z);
    if (!(end > start)) continue;
    segs.push({ start, end, text, speaker, words: estimateWords(text, start, end) });
  }
  return segs.sort((x, y) => x.start - y.start);
}

export function parseTranscript(content: string, filename = "", durationS?: number | null): ParsedTranscript {
  const c = content.replace(/^﻿/, "");
  if (/^WEBVTT/.test(c.trim()) || filename.toLowerCase().endsWith(".vtt")) return { engine: "uploaded_vtt", segments: parseCues(c.replace(/^WEBVTT[^\n]*\n/, "")), timings_estimated: true };
  if (/\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->/.test(c)) return { engine: "uploaded_srt", segments: parseCues(c), timings_estimated: true };
  // Plain text: split into sentences and distribute over the known duration.
  if (!durationS || durationS <= 0) throw new Error("Plain-text transcripts need the video duration (probe the source first)");
  const sentences = c.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  const total = sentences.reduce((a, s) => a + s.length, 0) || 1;
  let t = 0;
  const segments = sentences.map((s) => {
    const d = (s.length / total) * durationS;
    const { speaker, text } = speakerOf(s);
    const seg = { start: +t.toFixed(3), end: +(t + d).toFixed(3), text, speaker, words: estimateWords(text, t, t + d) };
    t += d;
    return seg;
  });
  return { engine: "manual_text", segments, timings_estimated: true };
}
