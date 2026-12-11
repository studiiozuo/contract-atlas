import "server-only";
// Typed client for the Python video service (video-service/CONTRACT.md).
import type { Caption, CaptionStyle, Crop } from "../db/types";
import type { InspectReport } from "../engine/quality";

export class VideoServiceError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}
const base = () => process.env.VIDEO_SERVICE_URL ?? "http://127.0.0.1:8000";

async function call<T>(p: string, body?: unknown, timeoutMs = 20 * 60_000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(base() + p, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", ...(process.env.VIDEO_SERVICE_TOKEN ? { "x-video-token": process.env.VIDEO_SERVICE_TOKEN } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new VideoServiceError(503, "video_service_unreachable", `Video service unreachable at ${base()}: ${(e as Error).message}`);
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new VideoServiceError(res.status, String(data.error ?? "error"), String(data.detail ?? data.error ?? res.statusText));
  return data as T;
}

export interface Health { ok: boolean; ffmpeg: string | null; ffprobe: boolean; faster_whisper: boolean; opencv: boolean; scenedetect: boolean; face_detection: boolean }
export interface Probe { duration: number; width: number; height: number; fps: number; video_codec: string; audio_codec: string | null; has_audio: boolean; size_bytes: number; format: string }
export interface Analysis { scenes: number[]; silences: { start: number; end: number }[]; loudness: { mean_db: number | null; max_db: number | null }; scene_engine: string }
export interface Transcript { engine: string; model: string; language: string; duration: number; segments: { start: number; end: number; text: string; speaker: string | null; words: { start: number; end: number; word: string; probability?: number }[] }[] }
export interface RenderResult { ok: true; output_key: string; thumbnail_key: string; duration: number; width: number; height: number; size_bytes: number; crop_mode_used: string; sha256: string; ffmpeg_seconds: number }

export const video = {
  health: () => call<Health>("/health", undefined, 5000),
  probe: (key: string) => call<Probe>("/probe", { key }),
  analyze: (key: string) => call<Analysis>("/analyze", { key }),
  transcribe: (key: string, model = process.env.WHISPER_MODEL ?? "base") => call<Transcript>("/transcribe", { key, model }, 60 * 60_000),
  render: (r: { source_key: string; output_key: string; thumbnail_key: string; start: number; end: number; crop: Crop; captions: Caption[]; style: CaptionStyle; hook_text?: string; cta_text?: string; normalize_audio?: boolean; width?: number; height?: number }) =>
    call<RenderResult>("/render", { width: 1080, height: 1920, normalize_audio: true, safe_zone: { top: 0.1, bottom: 0.2 }, ...r }),
  inspect: (key: string, expected: { width: number; height: number; min_duration: number; max_duration: number }, captions: Caption[]) => call<InspectReport>("/inspect", { key, expected, captions }),
};
