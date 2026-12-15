import { isIP } from "node:net";
import { z } from "zod";
import * as cheerio from "cheerio";
import robotsParser from "robots-parser";
import type { VideoEmbed } from "@sp/db";
import type { Ctx } from "../context.js";
import { defineTool, ToolError } from "../tool.js";

/** Sites whose terms forbid automated access. Never fetched. */
export const BLOCKED_HOSTS = [
  "linkedin.com", "facebook.com", "instagram.com", "x.com", "twitter.com", "tiktok.com",
  "glassdoor.com", "indeed.com", "crunchbase.com", "zoominfo.com", "apollo.io",
];
const isBlockedHost = (host: string) => BLOCKED_HOSTS.some((b) => host === b || host.endsWith("." + b));

const MAX_BYTES = 2_000_000;
const MAX_TEXT_CHARS = 15_000;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 15_000;

/** True for loopback, private, link-local and other non-public addresses. */
export function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number) as [number, number];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateIp(v6.slice(7));
  return v6 === "::1" || v6 === "::" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80");
}

async function assertPublicHost(url: URL, ctx: Ctx) {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isBlockedHost(host)) {
    throw new ToolError(`${host} forbids automated access in its terms; not fetched.`, "blocked_by_policy");
  }
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new ToolError(`Refusing to fetch private host ${host}`, "private_address");
  }
  const ips = isIP(host) ? [host] : await ctx.lookup(host).catch(() => {
    throw new ToolError(`Could not resolve ${host}`, "dns_error");
  });
  if (ips.some(isPrivateIp)) throw new ToolError(`Refusing to fetch ${host}: it resolves to a private address`, "private_address");
}

const robotsCache = new Map<string, ReturnType<typeof robotsParser> | null>();
async function robotsAllows(url: URL, ctx: Ctx): Promise<boolean> {
  const robotsUrl = `${url.protocol}//${url.host}/robots.txt`;
  if (!robotsCache.has(robotsUrl)) {
    let parsed: ReturnType<typeof robotsParser> | null = null;
    try {
      const res = await ctx.fetch(robotsUrl, { headers: { "User-Agent": ctx.userAgent }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      // 4xx: no robots.txt, everything allowed. 5xx: treat the whole site as disallowed (RFC 9309).
      if (res.ok) parsed = robotsParser(robotsUrl, await res.text());
      else if (res.status >= 500) parsed = robotsParser(robotsUrl, "User-agent: *\nDisallow: /");
    } catch {
      parsed = robotsParser(robotsUrl, "User-agent: *\nDisallow: /");
    }
    robotsCache.set(robotsUrl, parsed);
  }
  const r = robotsCache.get(robotsUrl);
  return r ? r.isAllowed(url.href, ctx.userAgent) !== false : true;
}
export const _clearRobotsCache = () => robotsCache.clear();

async function readCapped(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) { await reader.cancel(); break; }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

function classifyVideo(src: string): VideoEmbed["provider"] | null {
  if (/youtube(-nocookie)?\.com|youtu\.be/i.test(src)) return "youtube";
  if (/vimeo\.com/i.test(src)) return "vimeo";
  if (/wistia\.(com|net)|wi\.st/i.test(src)) return "wistia";
  return null;
}

/** Pull title, description, clean text, video embeds and social links out of an HTML page. */
export function extractPage(html: string, baseUrl: string) {
  const $ = cheerio.load(html);
  const abs = (u: string) => { try { return new URL(u, baseUrl).href; } catch { return u; } };

  const videos: VideoEmbed[] = [];
  const addVideo = (provider: VideoEmbed["provider"], url: string) => {
    if (!videos.some((v) => v.url === url)) videos.push({ provider, url });
  };
  $("iframe[src], iframe[data-src]").each((_, el) => {
    const src = abs($(el).attr("src") ?? $(el).attr("data-src") ?? "");
    const p = classifyVideo(src);
    if (p) addVideo(p, src);
  });
  $("video").each((_, el) => {
    const src = $(el).attr("src") ?? $(el).find("source[src]").first().attr("src");
    addVideo("html5", src ? abs(src) : `${baseUrl}#video`);
  });
  $('[class*="wistia_embed"], [class*="wistia_async_"]').each((_, el) => {
    const id = /wistia_async_(\w+)/.exec($(el).attr("class") ?? "")?.[1];
    addVideo("wistia", id ? `https://fast.wistia.net/embed/iframe/${id}` : `${baseUrl}#wistia`);
  });
  $('script[src*="wistia"]').each((_, el) => {
    const id = /medias\/(\w+)\.jsonp/.exec($(el).attr("src") ?? "")?.[1];
    if (id) addVideo("wistia", `https://fast.wistia.net/embed/iframe/${id}`);
  });

  const social: Record<string, string> = {};
  const SOCIAL: [string, RegExp][] = [
    ["youtube", /youtube\.com\/(@|c\/|channel\/|user\/)/i], ["vimeo", /vimeo\.com\/[\w-]+$/i],
    ["instagram", /instagram\.com\//i], ["tiktok", /tiktok\.com\/@/i], ["linkedin", /linkedin\.com\/company\//i],
    ["x", /(twitter|x)\.com\/\w+/i], ["facebook", /facebook\.com\//i],
  ];
  $("a[href]").each((_, el) => {
    const href = abs($(el).attr("href") ?? "");
    for (const [k, re] of SOCIAL) if (!social[k] && re.test(href)) social[k] = href;
  });

  const links = new Set<string>();
  $("a[href]").each((_, el) => {
    const href = abs($(el).attr("href") ?? "");
    try {
      const u = new URL(href);
      if (u.host === new URL(baseUrl).host && /about|product|service|solution|pricing|news|blog|press|careers|jobs/i.test(u.pathname)) {
        links.add(u.origin + u.pathname);
      }
    } catch { /* ignore */ }
  });

  const title = $("title").first().text().trim() || null;
  const description = $('meta[name="description"]').attr("content")?.trim() || $('meta[property="og:description"]').attr("content")?.trim() || null;
  $("script, style, noscript, svg, iframe, template").remove();
  const text = $("body").text().replace(/[ \t\r\f\v]+/g, " ").replace(/\s*\n\s*/g, "\n").replace(/\n{2,}/g, "\n").trim();

  return {
    title,
    description,
    text: text.length > MAX_TEXT_CHARS ? text.slice(0, MAX_TEXT_CHARS) + " …[truncated]" : text,
    videos,
    hasVideo: videos.length > 0,
    social,
    internalLinks: [...links].slice(0, 25),
  };
}

export const fetchWebsite = defineTool({
  name: "fetch_website",
  description:
    "Fetch one public web page (respecting robots.txt) and return its title, meta description, clean text, " +
    "detected video embeds (YouTube, Vimeo, Wistia, <video>), social links and useful internal links " +
    "(about, products, news, careers) to fetch next. Refuses LinkedIn and other sites whose terms forbid automated access.",
  input: z.object({
    url: z.url({ protocol: /^https?$/ }).max(2048).describe("Absolute http(s) URL"),
  }),
  async handler({ url }, ctx) {
    let current = new URL(url);
    let res: Response | undefined;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertPublicHost(current, ctx);
      if (!(await robotsAllows(current, ctx))) {
        throw new ToolError(`robots.txt on ${current.host} disallows ${current.pathname}`, "robots_disallowed");
      }
      res = await ctx.fetch(current.href, {
        redirect: "manual",
        headers: { "User-Agent": ctx.userAgent, Accept: "text/html,application/xhtml+xml" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const loc = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && loc) {
        current = new URL(loc, current);
        if (!/^https?:$/.test(current.protocol)) throw new ToolError("Redirect to a non-http URL", "bad_redirect");
        continue;
      }
      break;
    }
    if (!res || (res.status >= 300 && res.status < 400)) throw new ToolError("Too many redirects", "too_many_redirects");
    if (!res.ok) throw new ToolError(`${current.href} returned HTTP ${res.status}`, "http_error");
    const type = res.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml/i.test(type)) {
      throw new ToolError(`Not an HTML page (content-type: ${type || "unknown"})`, "not_html");
    }
    const html = await readCapped(res);
    return { url: current.href, status: res.status, ...extractPage(html, current.href) };
  },
});
