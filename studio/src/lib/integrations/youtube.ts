import "server-only";
// YouTube Data API v3 (official, key-based, public data only). Optional: YOUTUBE_API_KEY.
// Other networks (TikTok, Instagram, LinkedIn, Facebook, X) are recorded as links only — the app
// does not scrape them or bypass logins; add their official APIs if you have approved access.
import { take } from "../ratelimit";
import { recordUsage } from "../services";
import { cleanText } from "../security/untrusted";

export const youtubeConfigured = () => Boolean(process.env.YOUTUBE_API_KEY);

async function yt(path: string, params: Record<string, string>, agentId: string) {
  await take("youtube");
  const url = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("key", process.env.YOUTUBE_API_KEY!);
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  await recordUsage({ provider: "youtube", agentId, units: 1, costUsd: 0, cached: false, detail: `youtube ${path}` });
  if (!res.ok) throw new Error(`YouTube API ${res.status}`);
  return res.json() as Promise<{ items?: Record<string, unknown>[] }>;
}

export interface ChannelStats {
  channelId: string;
  title: string;
  subscribers?: number;
  views?: number;
  videoCount?: number;
  uploadsLast30Days: number;
  recentTitles: string[];
  animationInTitles: boolean;
}

/** Resolves a channel URL (/channel/ID or /@handle) and returns public statistics. */
export async function channelStats(channelUrl: string, agentId: string): Promise<ChannelStats | null> {
  const u = new URL(channelUrl);
  const idMatch = u.pathname.match(/\/channel\/([\w-]+)/);
  const handle = u.pathname.match(/\/@([\w.-]+)/)?.[1];
  const params: Record<string, string> = { part: "snippet,statistics,contentDetails" };
  if (idMatch) params.id = idMatch[1];
  else if (handle) params.forHandle = `@${handle}`;
  else return null;
  const ch = (await yt("channels", params, agentId)).items?.[0] as
    | { id: string; snippet: { title: string }; statistics: { subscriberCount?: string; viewCount?: string; videoCount?: string }; contentDetails: { relatedPlaylists: { uploads: string } } }
    | undefined;
  if (!ch) return null;
  const uploads = (await yt("playlistItems", { part: "snippet", playlistId: ch.contentDetails.relatedPlaylists.uploads, maxResults: "25" }, agentId)).items as
    | { snippet: { title: string; publishedAt: string } }[]
    | undefined;
  const since = Date.now() - 30 * 86_400_000;
  const titles = (uploads ?? []).map((i) => cleanText(i.snippet.title, 140));
  return {
    channelId: ch.id,
    title: cleanText(ch.snippet.title, 120),
    subscribers: ch.statistics.subscriberCount ? Number(ch.statistics.subscriberCount) : undefined,
    views: ch.statistics.viewCount ? Number(ch.statistics.viewCount) : undefined,
    videoCount: ch.statistics.videoCount ? Number(ch.statistics.videoCount) : undefined,
    uploadsLast30Days: (uploads ?? []).filter((i) => new Date(i.snippet.publishedAt).getTime() > since).length,
    recentTitles: titles.slice(0, 10),
    animationInTitles: titles.some((t) => /animat|cartoon|anime|motion graphic/i.test(t)),
  };
}
