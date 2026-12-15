import { beforeEach, describe, expect, it } from "vitest";
import { _clearRobotsCache, extractPage, isPrivateIp } from "../src/tools/website.js";
import { call, fakeFetch, html, json, makeCtx, ok, resetDb } from "./helpers.js";

beforeEach(async () => { await resetDb(); _clearRobotsCache(); });

const PAGE = `<!doctype html><html><head><title>Acme | Home</title><meta name="description" content="We make widgets.">
<script>var tracking=1</script><style>.x{}</style></head><body>
<nav><a href="/about">About</a><a href="/careers">Careers</a><a href="https://www.youtube.com/@acme">YT</a>
<a href="https://www.linkedin.com/company/acme">LI</a></nav>
<h1>Widgets for everyone</h1><p>Fast   widgets.</p>
<iframe src="https://www.youtube.com/embed/abc123"></iframe>
<iframe src="https://player.vimeo.com/video/42"></iframe>
<div class="wistia_embed wistia_async_xyz789"></div>
<video><source src="/media/hero.mp4"></video>
<iframe src="https://maps.google.com/embed"></iframe>
</body></html>`;

describe("fetch_website", () => {
  it("extracts text and every kind of video embed", () => {
    const p = extractPage(PAGE, "https://acme.com/");
    expect(p.title).toBe("Acme | Home");
    expect(p.description).toBe("We make widgets.");
    expect(p.text).toContain("Widgets for everyone");
    expect(p.text).toContain("Fast widgets.");
    expect(p.text).not.toContain("tracking");
    expect(p.videos.map((v) => v.provider).sort()).toEqual(["html5", "vimeo", "wistia", "youtube"]);
    expect(p.videos.find((v) => v.provider === "html5")!.url).toBe("https://acme.com/media/hero.mp4");
    expect(p.social).toMatchObject({ youtube: "https://www.youtube.com/@acme", linkedin: "https://www.linkedin.com/company/acme" });
    expect(p.internalLinks).toEqual(["https://acme.com/about", "https://acme.com/careers"]);
  });

  it("fetches a page that robots.txt allows", async () => {
    const fetch = fakeFetch({
      "https://acme.com/robots.txt": () => new Response("User-agent: *\nDisallow: /private", { status: 200 }),
      "https://acme.com/": () => html(PAGE),
    });
    const r = await ok(makeCtx({ fetch }), "fetch_website", { url: "https://acme.com/" });
    expect(r.hasVideo).toBe(true);
    expect(fetch.calls).toEqual(["https://acme.com/robots.txt", "https://acme.com/"]);
  });

  it("refuses paths robots.txt disallows, without fetching them", async () => {
    const fetch = fakeFetch({
      "https://acme.com/robots.txt": () => new Response("User-agent: *\nDisallow: /private", { status: 200 }),
    });
    const r = await call(makeCtx({ fetch }), "fetch_website", { url: "https://acme.com/private/page" });
    expect(r).toMatchObject({ ok: false, code: "robots_disallowed" });
    expect(fetch.calls).toEqual(["https://acme.com/robots.txt"]);
  });

  it("treats a missing robots.txt as allow-all", async () => {
    const fetch = fakeFetch({ "https://acme.com/robots.txt": () => new Response("", { status: 404 }), "https://acme.com/": () => html(PAGE) });
    expect((await call(makeCtx({ fetch }), "fetch_website", { url: "https://acme.com/" })).ok).toBe(true);
  });

  it("never touches LinkedIn or other ToS-restricted sites", async () => {
    const fetch = fakeFetch({});
    for (const url of ["https://www.linkedin.com/company/acme", "https://instagram.com/acme"]) {
      expect(await call(makeCtx({ fetch }), "fetch_website", { url })).toMatchObject({ ok: false, code: "blocked_by_policy" });
    }
    expect(fetch.calls).toEqual([]);
  });

  it("refuses private and local addresses", async () => {
    expect(await call(makeCtx(), "fetch_website", { url: "http://127.0.0.1/admin" })).toMatchObject({ code: "private_address" });
    expect(await call(makeCtx(), "fetch_website", { url: "http://localhost:3000/" })).toMatchObject({ code: "private_address" });
    const ctx = makeCtx({ lookup: async () => ["10.0.0.5"] });
    expect(await call(ctx, "fetch_website", { url: "https://intranet.acme.com/" })).toMatchObject({ code: "private_address" });
    expect(isPrivateIp("192.168.1.1")).toBe(true);
    expect(isPrivateIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateIp("8.8.8.8")).toBe(false);
  });

  it("re-checks every redirect hop", async () => {
    const fetch = fakeFetch({
      "https://acme.com/robots.txt": () => new Response("", { status: 404 }),
      "https://acme.com/": () => new Response(null, { status: 301, headers: { location: "https://www.linkedin.com/company/acme" } }),
    });
    expect(await call(makeCtx({ fetch }), "fetch_website", { url: "https://acme.com/" })).toMatchObject({ code: "blocked_by_policy" });
  });

  it("refuses non-HTML responses", async () => {
    const fetch = fakeFetch({
      "https://acme.com/robots.txt": () => new Response("", { status: 404 }),
      "https://acme.com/file.pdf": () => new Response("%PDF", { headers: { "content-type": "application/pdf" } }),
    });
    expect(await call(makeCtx({ fetch }), "fetch_website", { url: "https://acme.com/file.pdf" })).toMatchObject({ code: "not_html" });
  });
});

describe("search_businesses", () => {
  it("explains a missing API key", async () => {
    expect(await call(makeCtx(), "search_businesses", { query: "saas", location: "Austin" })).toMatchObject({ code: "missing_api_key" });
  });

  it("normalizes Places results, dropping closed, site-less and duplicate businesses", async () => {
    let sent: any;
    const fetch = fakeFetch({
      "https://places.googleapis.com/": (_u, init) => {
        sent = { headers: init?.headers, body: JSON.parse(String(init?.body)) };
        return json({ places: [
          { id: "p1", displayName: { text: "Acme" }, websiteUri: "https://www.acme.com/?utm=x", formattedAddress: "Austin", primaryTypeDisplayName: { text: "Software company" }, businessStatus: "OPERATIONAL" },
          { id: "p2", displayName: { text: "Acme Downtown" }, websiteUri: "https://acme.com", businessStatus: "OPERATIONAL" },
          { id: "p3", displayName: { text: "No Site" } },
          { id: "p4", displayName: { text: "Gone" }, websiteUri: "https://gone.com", businessStatus: "CLOSED_PERMANENTLY" },
        ] });
      },
    });
    const r = await ok(makeCtx({ fetch, env: { GOOGLE_PLACES_API_KEY: "k" } }), "search_businesses", { query: "saas", location: "Austin, TX", limit: 5 });
    expect(sent.body).toEqual({ textQuery: "saas in Austin, TX", pageSize: 5 });
    expect(sent.headers["X-Goog-Api-Key"]).toBe("k");
    expect(r.results).toEqual([{ placeId: "p1", name: "Acme", website: "https://www.acme.com/?utm=x", domain: "acme.com", address: "Austin", category: "Software company", reviewCount: null }]);
  });

  it("reports upstream errors", async () => {
    const fetch = fakeFetch({ "https://places.googleapis.com/": () => new Response("quota", { status: 429 }) });
    expect(await call(makeCtx({ fetch, env: { GOOGLE_PLACES_API_KEY: "k" } }), "search_businesses", { query: "saas", location: "Austin" })).toMatchObject({ code: "upstream_error" });
  });
});

describe("find_email", () => {
  it("returns null without a Hunter key", async () => {
    expect(await ok(makeCtx(), "find_email", { domain: "acme.com" })).toMatchObject({ email: null });
  });

  it("refuses consumer mail domains", async () => {
    expect(await call(makeCtx(), "find_email", { domain: "gmail.com" })).toMatchObject({ code: "free_mail" });
  });

  it("prefers an address matching the role over a higher-confidence one", async () => {
    const fetch = fakeFetch({
      "https://api.hunter.io/v2/domain-search": (u) => {
        expect(u.searchParams.get("domain")).toBe("acme.com");
        return json({ data: { emails: [
          { value: "ceo@acme.com", confidence: 99, position: "CEO", type: "personal" },
          { value: "Jane@Acme.com", confidence: 80, first_name: "Jane", last_name: "Doe", position: "Head of Marketing", type: "personal", linkedin: "https://www.linkedin.com/in/jane" },
          { value: "someone@othersite.com", confidence: 100, position: "Marketing" },
        ] } });
      },
    });
    const r = await ok(makeCtx({ fetch, env: { HUNTER_API_KEY: "k" } }), "find_email", { domain: "www.acme.com", role: "marketing" });
    expect(r).toMatchObject({ email: "jane@acme.com", name: "Jane Doe", role: "Head of Marketing", confidence: 80, roleMatch: true, isRoleAddress: false, linkedinUrl: "https://www.linkedin.com/in/jane" });
  });

  it("handles a bad key", async () => {
    const fetch = fakeFetch({ "https://api.hunter.io/": () => new Response("", { status: 401 }) });
    expect(await call(makeCtx({ fetch, env: { HUNTER_API_KEY: "k" } }), "find_email", { domain: "acme.com" })).toMatchObject({ code: "upstream_auth" });
  });
});
