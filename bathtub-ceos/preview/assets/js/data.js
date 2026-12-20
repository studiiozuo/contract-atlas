/* ==========================================================================
   BATHTUB CEOs — Preview catalogue & content (DEMO DATA)
   --------------------------------------------------------------------------
   Everything here is draft/demonstration content for the Phase One preview.
   - Products are DRAFTS. Nothing is manufactured, stocked or for sale.
   - Supplier status is "unconfirmed" until a print-on-demand supplier
     validates each blank, print method and cost.
   - Agent activity shown on the site is ILLUSTRATIVE, never live data.
   In the WordPress theme (Phase Three) the catalogue below is replaced by
   WooCommerce data that the theme prints into window.BC_WP (same shape).
   ========================================================================== */
(function (root) {
  "use strict";

  // Garment colourways. `ink`/`accent` drive the print artwork colours so
  // artwork stays legible on every blank (print artwork is generated
  // separately from the garment mockup — see mockups.js).
  const COLORS = {
    obsidian:  { id: "obsidian",  name: "Obsidian",  hex: "#121212", tone: "dark",  ink: "#F4F4F0", accent: "#C4FF00" },
    porcelain: { id: "porcelain", name: "Porcelain", hex: "#EEEDE6", tone: "light", ink: "#0B0B0B", accent: "#7FA300" },
    chrome:    { id: "chrome",    name: "Chrome Heather", hex: "#8E8E8B", tone: "light", ink: "#0B0B0B", accent: "#F4F4F0" },
    bone:      { id: "bone",      name: "Bone",      hex: "#D8D3C4", tone: "light", ink: "#0B0B0B", accent: "#6E8C00" },
    lime:      { id: "lime",      name: "Cyber Lime", hex: "#C4FF00", tone: "light", ink: "#0B0B0B", accent: "#0B0B0B" },
  };

  const TEE_SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL"];
  const HOODIE_SIZES = ["S", "M", "L", "XL", "2XL", "3XL"];

  const p = (n, id, name, type, price, art, colors, tagline, extra = {}) => ({
    id, sku: `BC-D001-${String(n).padStart(2, "0")}`, name, type, price, art,
    colors: colors.map((c) => COLORS[c]),
    sizes: type === "tee" ? TEE_SIZES : type === "hoodie" ? HOODIE_SIZES : type === "robe" ? ["S/M", "L/XL"] : ["One size"],
    tagline,
    collection: "drop-001",
    // Founder approved all Drop 001 pieces on 2026-12-15 (see approvals/approval-log.jsonl).
    // Approved ≠ published: ordering stays off until a supplier is confirmed and payments are set up.
    status: "approved",              // draft | approved | published
    supplier: "unconfirmed",         // unconfirmed | validated
    availability: "Pre-release",     // never "In stock" until supplier confirms
    ...extra,
  });

  let PRODUCTS = [
    p(1,  "executive-tee",        "The Executive Tee",        "tee",    35, "executive",  ["obsidian", "porcelain", "chrome"], "The uniform for running it from anywhere."),
    p(2,  "ai-workforce-tee",     "AI Workforce Tee",         "tee",    35, "workforce",  ["obsidian", "porcelain"], "1 human. 100 agents. One org chart."),
    p(3,  "mobile-mogul-tee",     "Mobile Mogul Tee",         "tee",    35, "mogul",      ["porcelain", "obsidian"], "My phone is my HQ."),
    p(4,  "zero-cubicles-tee",    "Zero Cubicles Tee",        "tee",    35, "cubicles",   ["obsidian", "chrome"], "The cubicle has been decommissioned."),
    p(5,  "powered-by-prompts-tee","Powered by Prompts Tee",  "tee",    35, "prompts",    ["obsidian", "porcelain"], "Runs on caffeine and context windows."),
    p(6,  "ceo-mode-tee",         "CEO Mode Tee",             "tee",    35, "ceomode",    ["obsidian", "porcelain", "lime"], "Toggle on. Stay on."),
    p(7,  "automate-the-hustle-tee","Automate the Hustle Tee","tee",    35, "automate",   ["obsidian", "bone"], "Work the system. Let the system work."),
    p(8,  "maximum-leverage-tee", "Maximum Leverage Tee",     "tee",    35, "leverage",   ["porcelain", "obsidian"], "Maximum leverage. Minimum overhead."),
    p(9,  "bathtub-to-boardroom-tee","Bathtub to Boardroom Tee","tee",  35, "boardroom",  ["obsidian", "porcelain"], "Same CEO. Different water pressure."),
    p(10, "digital-founder-tee",  "The Digital Founder Tee",  "tee",    35, "founder",    ["obsidian", "chrome"], "Founder ID #0001. Verified by nobody."),
    p(11, "ai-workforce-hoodie",  "AI Workforce Hoodie",      "hoodie", 65, "workforce",  ["obsidian", "bone"], "Heavyweight org chart. Zero HR meetings."),
    p(12, "ceo-mode-hoodie",      "CEO Mode Hoodie",          "hoodie", 65, "ceomode",    ["obsidian", "chrome"], "The flagship. Switch it on."),
    p(13, "executive-hoodie",     "The Executive Hoodie",     "hoodie", 65, "executive",  ["bone", "obsidian"], "Board meeting? Wear this to it."),
    p(14, "signature-ceo-robe",   "Signature CEO Bathrobe",   "robe",   95, "robe",       ["porcelain", "obsidian"], "Where the empire actually gets run."),
    p(15, "ceo-mode-cap",         "CEO Mode Cap",             "cap",    30, "capceo",     ["obsidian", "porcelain", "lime"], "Status: activated."),
    // Quote tees: lines from the Slogan Machine, set in its print layouts (see QUOTES below)
    p(16, "fired-my-boss-tee",    "Fired My Boss Tee",        "tee",    35, "q01",        ["obsidian"],  "Fired my boss. Hired 100 agents.", { quote: true }),
    p(17, "soft-life-tee",        "Soft Life Tee",            "tee",    35, "q02",        ["porcelain"], "Soft life. Hard KPIs.", { quote: true }),
    p(18, "ship-sleep-repeat-tee","Ship Sleep Repeat Tee",    "tee",    35, "q03",        ["chrome"],    "Ship. Sleep. Repeat.", { quote: true }),
    // KAI × BATHTUB CEOs, Episode 01 collab: added and featured by the founder on 2026-12-20 (see approvals/approval-log.jsonl).
    // Images are AI-rendered mockups supplied by the founder; separate print files are still to come.
    p(19, "kai-episode-01-tee",   "KAI × BATHTUB CEOs Episode 01 Tee",    "tee",    35, "kai01", ["porcelain"],     "Kai, Episode 01. Running it from the tub.", { featured: true }),
    p(20, "kai-episode-01-hoodie","KAI × BATHTUB CEOs Episode 01 Hoodie", "hoodie", 65, "kai01", ["obsidian"], "Kai, Episode 01. The city at sunset, the office in the bath.", { featured: true }),
  ];
  // Print artwork for quote tees = Slogan Machine line + Drop Designer layout (rendered by mockups.js)
  const QUOTES = {
    q01: { text: "Fired my boss. Hired 100 agents.", tone: "savage",    layout: "poster" },
    q02: { text: "Soft life. Hard KPIs.",            tone: "wholesome", layout: "badge" },
    q03: { text: "Ship. Sleep. Repeat.",             tone: "techy",     layout: "terminal" },
  };

  const OFFICES = [
    { id: "bathtub", label: "Bathtub", slogan: "Run empires from anywhere.", sub: "Water temperature: perfect. Inbox: zero.", outfit: ["signature-ceo-robe", "ceo-mode-cap", "ceo-mode-tee"], status: "HQ_LOCATION=TUB · BUBBLES=OPTIMAL" },
    { id: "car", label: "Luxury car", slogan: "I don't clock in. I log in.", sub: "Parked, not driving. Shipping, not commuting.", outfit: ["executive-hoodie", "mobile-mogul-tee", "ceo-mode-cap"], status: "HQ_LOCATION=PASSENGER_SEAT · ENGINE=OFF" },
    { id: "rooftop", label: "Rooftop", slogan: "Maximum leverage. Minimum overhead.", sub: "The only ceiling is the sky.", outfit: ["ai-workforce-hoodie", "maximum-leverage-tee"], status: "HQ_LOCATION=ROOF · ALTITUDE=HIGH" },
    { id: "beach", label: "Beach", slogan: "The office is everywhere.", sub: "Out of office. Still in business.", outfit: ["zero-cubicles-tee", "ceo-mode-cap"], status: "HQ_LOCATION=SHORELINE · TIDE=IN" },
    { id: "coffee", label: "Coffee shop", slogan: "Powered by prompts.", sub: "One oat latte. Forty-seven shipped tasks.", outfit: ["powered-by-prompts-tee", "ceo-mode-hoodie"], status: "HQ_LOCATION=CORNER_TABLE · WIFI=STRONG" },
    { id: "airport", label: "Airport", slogan: "My phone is my HQ.", sub: "Gate B12. Boarding group: founder.", outfit: ["digital-founder-tee", "executive-hoodie"], status: "HQ_LOCATION=GATE_B12 · MODE=AIRPLANE_SAFE" },
    { id: "bedroom", label: "Bedroom", slogan: "CEO mode activated.", sub: "Commute time: zero seconds.", outfit: ["ceo-mode-tee", "signature-ceo-robe"], status: "HQ_LOCATION=BED · COMMUTE=0s" },
    { id: "hotel", label: "Hotel suite", slogan: "Artificial intelligence. Real independence.", sub: "Room service for you. Agent service for the business.", outfit: ["bathtub-to-boardroom-tee", "ai-workforce-hoodie", "ceo-mode-cap"], status: "HQ_LOCATION=SUITE_2401 · DND=ON" },
  ];

  // Illustrative only. In the Command Center (Phase Four) agent cards read
  // real job status from the backend queue — never fabricated.
  const AGENTS = [
    { id: "design", n: "01", name: "Design Agent", glyph: "✦", logs: ["drafting <b>3 graphic concepts</b> for Drop 002", "vectorising artwork → <b>print-ready SVG</b>", "awaiting <b>founder approval</b>"] },
    { id: "marketing", n: "02", name: "Marketing Agent", glyph: "◎", logs: ["writing <b>12 hook variations</b>", "storyboarding a <b>15s Short</b>", "queued for <b>human review</b>"] },
    { id: "sales", n: "03", name: "Sales Agent", glyph: "▲", logs: ["answering a <b>sizing question</b>", "suggesting a <b>matching cap</b>", "flagging a <b>discount request</b> for approval"] },
    { id: "fulfillment", n: "04", name: "Fulfillment Agent", glyph: "■", logs: ["checking <b>supplier availability</b>", "matching order → <b>print file</b>", "holding until <b>supplier confirmed</b>"] },
    { id: "finance", n: "05", name: "Finance Agent", glyph: "$", logs: ["estimating <b>unit margins</b>", "reconciling <b>processor fees</b>", "marking figures as <b>estimates</b>"] },
    { id: "ops", n: "06", name: "Operations Agent", glyph: "⌘", logs: ["running <b>QA on mobile checkout</b>", "rotating <b>preview links</b>", "writing the <b>audit log</b>"] },
  ];

  const LOOKS = [
    { id: "look-01", name: "Look 01 — Boardroom Bath", note: "Robe over tee. Cap optional. Meetings declined.", items: [
      { id: "signature-ceo-robe", color: "porcelain", x: 38, y: 46, px: 50, py: 52 }, { id: "ceo-mode-cap", color: "obsidian", x: 76, y: 18, px: 51, py: 6 }, { id: "ceo-mode-tee", color: "obsidian", x: 78, y: 70, px: 50, py: 22 } ] },
    { id: "look-02", name: "Look 02 — Main Character Energy", note: "All obsidian. One lime signal.", items: [
      { id: "ceo-mode-hoodie", color: "obsidian", x: 36, y: 44, px: 37, py: 34 }, { id: "powered-by-prompts-tee", color: "obsidian", x: 78, y: 66, px: 50, py: 24 }, { id: "ceo-mode-cap", color: "lime", x: 78, y: 18, px: 50, py: 4 } ] },
    { id: "look-03", name: "Look 03 — Gate B12", note: "Carry-on only. Phone at 100%.", items: [
      { id: "executive-hoodie", color: "bone", x: 36, y: 44, px: 41, py: 30 }, { id: "digital-founder-tee", color: "obsidian", x: 78, y: 66, px: 50, py: 36 }, { id: "ceo-mode-cap", color: "porcelain", x: 78, y: 18, px: 51, py: 5 } ] },
  ];

  const FEED = [
    { cat: "AI entrepreneurs", title: "The one-person company is the new garage band", dek: "Why the next wave of founders hires agents before employees — and what still needs a human.", mins: 6, art: "grid", feature: true },
    { cat: "Smartphone businesses", title: "Everything you can run from a 6.1-inch screen", dek: "A field guide to shipping, selling and support with one thumb.", mins: 4, art: "phone" },
    { cat: "Founder lifestyles", title: "Office hours are a state of mind", dek: "Bathtubs, back seats and hotel desks: where founders actually do deep work.", mins: 5, art: "tub" },
    { cat: "Automation workflows", title: "Draft → approve → ship: the loop that keeps you in control", dek: "Agents do the busywork. The founder keeps the final yes.", mins: 7, art: "flow" },
    { cat: "Technology news", title: "Agent tooling, explained without the hype", dek: "What changed this quarter, and what it means for solo operators.", mins: 5, art: "signal" },
    { cat: "Startup culture", title: "Zero cubicles, zero apologies", dek: "Notes on building a serious business that doesn't look like one.", mins: 3, art: "cubes" },
    { cat: "Behind the scenes", title: "Inside Drop 001: from prompt to print file", dek: "How the first ten graphics went from idea to supplier-ready artwork.", mins: 8, art: "print" },
  ];

  const TICKER = ["BUILT FOR THE AI GENERATION", "CEO MODE ACTIVATED", "RUN EMPIRES FROM ANYWHERE", "INDEPENDENT ANIMATION STUDIO"];

  const CEO_MESSAGES = [
    "I don't clock in. I log in.",
    "1 human. 100 agents. Zero cubicles.",
    "Maximum leverage. Minimum overhead.",
    "My phone is my HQ.",
    "Artificial intelligence. Real independence.",
    "The office is everywhere.",
  ];

  /* ---- WordPress bridge (Phase Three) ----------------------------------
     The theme prints window.BC_WP = { products: [...], urls: {...} } from
     WooCommerce. Only products the viewer may see are included (drafts only
     for the founder or a valid preview link), so curated sets are pruned. */
  const WP = root.BC_WP;
  if (WP && Array.isArray(WP.products)) {
    PRODUCTS = WP.products
      .filter((r) => r.colors.every((c) => COLORS[c]))
      .map((r) => p(r.n, r.id, r.name, r.type, r.price, r.art, r.colors, r.tagline, { featured: !!r.featured, status: r.status, supplier: r.supplier, availability: r.availability, url: r.url }));
  }
  const known = (id) => PRODUCTS.some((x) => x.id === id);
  OFFICES.forEach((o) => { o.outfit = o.outfit.filter(known); });
  for (let i = LOOKS.length - 1; i >= 0; i--) { LOOKS[i].items = LOOKS[i].items.filter((it) => known(it.id)); if (!LOOKS[i].items.length) LOOKS.splice(i, 1); }

  // Page links. Static preview uses the .html files; WordPress overrides them.
  const U = (WP && WP.urls) || {};
  root.BC_URL = {
    home: U.home || "index.html", shop: U.shop || "shop.html", tools: U.tools || "tools.html",
    product: (id) => { const x = PRODUCTS.find((q) => q.id === id); return (x && x.url) || `product.html?id=${encodeURIComponent(id)}`; },
    // Product page opened on a given colourway (product.html reads ?color=).
    productIn: (id, colorId) => { const u = root.BC_URL.product(id); return colorId ? `${u}${u.includes("?") ? "&" : "?"}color=${encodeURIComponent(colorId)}` : u; },
  };

  /* Agent Floor event bus (CEO Mode). Modules call this only when something
     really happened on the page; the floor never invents activity. */
  root.BC_AGENT_SAY = (id, text) => {
    const ev = { id, text: String(text), t: Date.now() };
    (root.BC_AGENT_Q = root.BC_AGENT_Q || []).push(ev);
    if (root.BC_AGENT_Q.length > 40) root.BC_AGENT_Q.shift();
    if (root.document && root.CustomEvent) root.document.dispatchEvent(new root.CustomEvent("bc:agent", { detail: ev }));
  };

  root.BC_DATA = { COLORS, PRODUCTS, QUOTES, OFFICES, AGENTS, LOOKS, FEED, TICKER, CEO_MESSAGES,
    byId: (id) => PRODUCTS.find((x) => x.id === id) };
})(typeof window !== "undefined" ? window : globalThis);
