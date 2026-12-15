import { z } from "zod";
import { isFreeMailDomain, isRoleAddress, normalizeDomain } from "@sp/db";
import { defineTool, ToolError } from "../tool.js";

const HunterResponse = z.object({
  data: z.object({
    emails: z.array(z.object({
      value: z.string(),
      type: z.string().nullish(), // "personal" | "generic"
      confidence: z.number().nullish(),
      first_name: z.string().nullish(),
      last_name: z.string().nullish(),
      position: z.string().nullish(),
      department: z.string().nullish(),
      linkedin: z.string().nullish(),
    })).default([]),
  }),
});

/** Words that make a Hunter result a good match for the requested role. */
const ROLE_HINTS: Record<string, string[]> = {
  marketing: ["marketing", "brand", "growth", "content", "demand", "cmo"],
  communications: ["communication", "comms", "pr", "press", "public relations"],
  founder: ["founder", "ceo", "owner", "president", "managing director"],
  sales: ["sales", "business development", "partnership"],
};

export const findEmail = defineTool({
  name: "find_email",
  description:
    "Find a business email at a domain for a role (e.g. marketing, founder) using Hunter.io. " +
    "Returns { email: null } when HUNTER_API_KEY is not set or nothing suitable is found. " +
    "Only business-domain addresses are returned. LinkedIn URLs are passed through if Hunter has them; never scraped.",
  input: z.object({
    domain: z.string().trim().min(3).max(253).transform((d, c) => {
      const n = normalizeDomain(d);
      if (!n) { c.addIssue({ code: "custom", message: "not a valid domain" }); return z.NEVER; }
      return n;
    }),
    role: z.string().trim().min(2).max(60).default("marketing").describe("marketing, communications, founder, sales, or a job title"),
  }),
  async handler({ domain, role }, ctx) {
    if (isFreeMailDomain(domain)) throw new ToolError(`${domain} is a consumer mail provider, not a business`, "free_mail");
    const key = ctx.env.HUNTER_API_KEY;
    if (!key) return { email: null, reason: "HUNTER_API_KEY not set; add a contact manually or set the key." };

    const u = new URL("https://api.hunter.io/v2/domain-search");
    u.searchParams.set("domain", domain);
    u.searchParams.set("limit", "25");
    u.searchParams.set("api_key", key);
    const res = await ctx.fetch(u, { signal: AbortSignal.timeout(15_000) });
    if (res.status === 401 || res.status === 403) throw new ToolError("Hunter rejected the API key", "upstream_auth");
    if (res.status === 429) throw new ToolError("Hunter rate limit reached; try later", "rate_limited");
    if (!res.ok) throw new ToolError(`Hunter returned ${res.status}`, "upstream_error");
    const { data } = HunterResponse.parse(await res.json());

    const hints = ROLE_HINTS[role.toLowerCase()] ?? [role.toLowerCase()];
    const matches = (s?: string | null) => !!s && hints.some((h) => s.toLowerCase().includes(h));
    const candidates = data.emails
      .filter((e) => e.value.toLowerCase().endsWith("@" + domain) || e.value.toLowerCase().endsWith("." + domain))
      .map((e) => {
        const roleMatch = matches(e.position) || matches(e.department) || matches(e.value.split("@")[0]);
        return { e, rank: (roleMatch ? 1000 : 0) + (e.confidence ?? 0) };
      })
      .sort((a, b) => b.rank - a.rank);

    const best = candidates[0];
    if (!best) return { email: null, reason: "Hunter found no addresses at this domain." };
    const e = best.e;
    return {
      email: e.value.toLowerCase(),
      name: [e.first_name, e.last_name].filter(Boolean).join(" ") || null,
      role: e.position ?? e.department ?? null,
      confidence: e.confidence ?? null,
      isRoleAddress: e.type === "generic" || isRoleAddress(e.value),
      roleMatch: best.rank >= 1000,
      linkedinUrl: e.linkedin ?? null,
      source: "hunter",
    };
  },
});
