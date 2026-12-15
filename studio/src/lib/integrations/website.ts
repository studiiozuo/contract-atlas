import "server-only";
// Public website reader. Fetches a company's own public pages (home + a few about/team/contact
// pages), honouring robots.txt, with timeouts, size caps and SSRF protection. It extracts facts
// deterministically; any AI interpretation happens later on the fenced, cleaned text.
import { take } from "../ratelimit";
import { recordUsage } from "../services";
import { cleanText, isPublicHttpUrl } from "../security/untrusted";
import type { SocialLink } from "../types";

const UA = `StudioLeadResearch/1.0 (+${process.env.APP_URL ?? "https://example.com"}/about-bot; public pages only)`;
const MAX_BYTES = 1_500_000;

async function fetchText(url: string, timeoutMs = 12_000): Promise<{ status: number; text: string; finalUrl: string }> {
  if (!isPublicHttpUrl(url)) throw new Error("Refusing to fetch a non-public URL");
  await take("web");
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,text/plain" }, redirect: "follow", signal: AbortSignal.timeout(timeoutMs) });
  if (!isPublicHttpUrl(res.url || url)) throw new Error("Redirected to a non-public URL");
  const reader = res.body?.getReader();
  let text = "";
  if (reader) {
    const dec = new TextDecoder();
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      text += dec.decode(value, { stream: true });
      if (bytes > MAX_BYTES) {
        await reader.cancel();
        break;
      }
    }
  }
  return { status: res.status, text, finalUrl: res.url || url };
}

const robotsCache = new Map<string, { rules: string[]; at: number }>();
/** Minimal robots.txt check for the `*` group (and our UA token). */
export async function robotsAllows(url: string): Promise<boolean> {
  const u = new URL(url);
  const origin = u.origin;
  let entry = robotsCache.get(origin);
  if (!entry || Date.now() - entry.at > 86_400_000) {
    let rules: string[] = [];
    try {
      const r = await fetchText(`${origin}/robots.txt`, 6000);
      if (r.status === 200) {
        let applies = false;
        for (const raw of r.text.split(/\r?\n/)) {
          const line = raw.replace(/#.*/, "").trim();
          const [k, ...v] = line.split(":");
          const val = v.join(":").trim();
          if (/^user-agent$/i.test(k)) applies = val === "*" || /studioleadresearch/i.test(val);
          else if (applies && /^disallow$/i.test(k) && val) rules.push(val);
          else if (applies && /^allow$/i.test(k) && val) rules = rules.filter((x) => !val.startsWith(x) || x.length > val.length);
        }
      }
    } catch {
      /* no robots.txt reachable → allowed */
    }
    entry = { rules, at: Date.now() };
    robotsCache.set(origin, entry);
  }
  const path = u.pathname || "/";
  return !entry.rules.some((r) => path.startsWith(r));
}

const SOCIAL_HOSTS: [RegExp, SocialLink["platform"]][] = [
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, "youtube"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)linkedin\.com$/, "linkedin"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)facebook\.com$/, "facebook"],
  [/(^|\.)(x|twitter)\.com$/, "x"],
];
const COMPLEXITY = ["platform", "api", "integration", "workflow", "automation", "machine learning", "ai-powered", "infrastructure", "compliance", "analytics", "enterprise", "sdk", "blockchain", "protocol", "data pipeline", "security"];

export interface PageFacts {
  url: string;
  status: number;
  title?: string;
  metaDescription?: string;
  ogImage?: string;
  headings: string[];
  text: string;
  links: string[];
  videoEmbeds: string[];
  emails: string[];
}

function attr(tag: string, name: string) {
  return tag.match(new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1];
}

export function extractPage(html: string, baseUrl: string, status = 200): PageFacts {
  const clean = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const title = cleanText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1], 200) || undefined;
  const metaTags = html.match(/<meta[^>]+>/gi) ?? [];
  const meta = (n: string) => metaTags.map((t) => ((attr(t, "name") ?? attr(t, "property") ?? "").toLowerCase() === n ? attr(t, "content") : undefined)).find(Boolean);
  const headings = [...clean.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)].map((m) => cleanText(m[1], 160)).filter(Boolean).slice(0, 25);
  const links: string[] = [];
  for (const m of clean.matchAll(/<a[^>]+href\s*=\s*["']([^"'#]+)["']/gi)) {
    try {
      links.push(new URL(m[1], baseUrl).toString());
    } catch {
      /* ignore */
    }
  }
  const videoEmbeds = new Set<string>();
  for (const m of html.matchAll(/<(iframe|video|source)[^>]+src\s*=\s*["']([^"']+)["']/gi)) {
    const src = m[2];
    if (/youtube|youtu\.be|vimeo|wistia|loom|vidyard|\.mp4|\.webm|\.m3u8/i.test(src)) videoEmbeds.add(src.slice(0, 300));
  }
  for (const l of links) if (/youtube\.com\/watch|youtu\.be\/|vimeo\.com\/\d+|wistia/i.test(l)) videoEmbeds.add(l);
  const emails = new Set<string>();
  for (const m of html.matchAll(/mailto:([^"'?>\s]+)/gi)) emails.add(decodeURIComponent(m[1]).toLowerCase());
  const text = cleanText(clean, 20000);
  for (const m of text.matchAll(/\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi)) if (!/\.(png|jpg|jpeg|gif|webp|svg)$/i.test(m[0])) emails.add(m[0].toLowerCase());
  return {
    url: baseUrl,
    status,
    title,
    metaDescription: cleanText(meta("description") ?? meta("og:description"), 400) || undefined,
    ogImage: meta("og:image"),
    headings,
    text,
    links: [...new Set(links)].slice(0, 400),
    videoEmbeds: [...videoEmbeds].slice(0, 20),
    emails: [...emails].slice(0, 20),
  };
}

export function socialLinksFrom(links: string[]): SocialLink[] {
  const out = new Map<string, SocialLink>();
  for (const l of links) {
    try {
      const u = new URL(l);
      for (const [re, platform] of SOCIAL_HOSTS) {
        if (re.test(u.hostname) && u.pathname.length > 1 && !/\/(share|intent|sharer|watch\?)/.test(u.pathname + u.search)) {
          if (!out.has(platform)) out.set(platform, { platform, url: `${u.origin}${u.pathname}`.replace(/\/$/, "") });
        }
      }
    } catch {
      /* ignore */
    }
  }
  return [...out.values()];
}

export interface SiteScan {
  ok: boolean;
  robotsAllowed: boolean;
  status: number;
  pages: PageFacts[];
  home?: PageFacts;
  socialLinks: SocialLink[];
  contactPages: string[];
  teamPages: string[];
  emails: { email: string; pageUrl: string }[];
  videoEmbeds: string[];
  complexityHints: string[];
  animationMentioned: boolean;
  wordCount: number;
  error?: string;
}

/** Reads the home page plus up to `extraPages` about/team/contact pages on the same host. */
export async function scanWebsite(website: string, agentId: string, extraPages = 3): Promise<SiteScan> {
  const base = website.startsWith("http") ? website : `https://${website}`;
  const empty: SiteScan = { ok: false, robotsAllowed: true, status: 0, pages: [], socialLinks: [], contactPages: [], teamPages: [], emails: [], videoEmbeds: [], complexityHints: [], animationMentioned: false, wordCount: 0 };
  try {
    if (!(await robotsAllows(base))) return { ...empty, robotsAllowed: false, error: "robots.txt disallows the home page" };
    const r = await fetchText(base);
    await recordUsage({ provider: "web", agentId, units: 1, costUsd: 0, cached: false, detail: `GET ${new URL(r.finalUrl).hostname}` });
    const home = extractPage(r.text, r.finalUrl, r.status);
    const host = new URL(r.finalUrl).hostname;
    const internal = home.links.filter((l) => {
      try {
        return new URL(l).hostname === host;
      } catch {
        return false;
      }
    });
    const contactPages = internal.filter((l) => /contact|get-in-touch|book|demo/i.test(new URL(l).pathname)).slice(0, 5);
    const teamPages = internal.filter((l) => /about|team|leadership|people|company|founders/i.test(new URL(l).pathname)).slice(0, 5);
    const toFetch = [...new Set([...teamPages.slice(0, 2), ...contactPages.slice(0, 1)])].slice(0, extraPages);
    const pages = [home];
    for (const p of toFetch) {
      try {
        if (!(await robotsAllows(p))) continue;
        const pr = await fetchText(p);
        if (pr.status < 400) pages.push(extractPage(pr.text, pr.finalUrl, pr.status));
        await recordUsage({ provider: "web", agentId, units: 1, costUsd: 0, cached: false, detail: `GET ${new URL(p).pathname}` });
      } catch {
        /* skip page */
      }
    }
    const allText = pages.map((p) => p.text).join(" ").toLowerCase();
    const emails = pages.flatMap((p) => p.emails.map((email) => ({ email, pageUrl: p.url })));
    return {
      ok: r.status < 400,
      robotsAllowed: true,
      status: r.status,
      pages,
      home,
      socialLinks: socialLinksFrom(pages.flatMap((p) => p.links)),
      contactPages,
      teamPages,
      emails: emails.filter((e, i) => emails.findIndex((x) => x.email === e.email) === i),
      videoEmbeds: [...new Set(pages.flatMap((p) => p.videoEmbeds))],
      complexityHints: COMPLEXITY.filter((k) => allText.includes(k)),
      animationMentioned: /\banimat(ed|ion)\b|\bmotion graphics\b|\bexplainer video\b/.test(allText),
      wordCount: allText.split(/\s+/).length,
      error: r.status >= 400 ? `HTTP ${r.status}` : undefined,
    };
  } catch (e) {
    return { ...empty, error: e instanceof Error ? e.message : String(e) };
  }
}
