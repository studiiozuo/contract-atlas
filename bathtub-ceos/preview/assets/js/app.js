/* ==========================================================================
   BATHTUB CEOs — Storefront preview interactions (vanilla JS, no framework)
   Progressive enhancement: every section has static markup; JS renders the
   catalogue, wires the preview bag/wishlist, CEO Mode and the selectors.
   In the WordPress theme (Phase Three) the same modules hydrate
   server-rendered WooCommerce markup and talk to the Store API instead of
   localStorage.
   ========================================================================== */
{
  const { PRODUCTS, OFFICES, AGENTS, LOOKS, FEED, TICKER, CEO_MESSAGES, COLORS, byId } = window.BC_DATA;
  const { mockupSVG, visual, esc } = window.BC_MOCKUPS;
  const SC = window.BC_SCENES;
  const IMG = window.BC_IMG || { office: {}, look: {}, feed: {}, product: {} };
  const photo = (src, alt, cls = "", eager = false) => `<img src="${esc(src)}" alt="${esc(alt)}" class="w-full h-full object-cover ${cls}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" draggable="false">`;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const money = (n) => `$${n.toFixed(0)}`;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const page = document.body.dataset.page;

  /* ---------------- persistence (one viewer's convenience only) ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem("bc." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("bc." + k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };
  let bag = store.get("bag", []);
  let wish = store.get("wish", []);

  /* ---------------- toasts ---------------- */
  function toast(msg, icon = "i-check") {
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `<svg width="20" height="20" aria-hidden="true"><use href="#${icon}"/></svg><span></span>`;
    el.querySelector("span").textContent = msg;
    $("[data-toasts]").append(el);
    setTimeout(() => { el.style.transition = "opacity .3s"; el.style.opacity = "0"; setTimeout(() => el.remove(), 320); }, 2600);
  }
  window.BC_TOAST = toast;

  /* ---------------- ticker ---------------- */
  const tick = $("[data-ticker]");
  if (tick) {
    const star = `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-star"/></svg>`;
    const run = TICKER.concat(TICKER, TICKER).map((t) => `<span class="ticker-item">${esc(t)} ${star}</span>`).join("");
    tick.innerHTML = run + run;
  }

  /* ---------------- product cards ---------------- */
  const defaultSize = (p) => (p.sizes.includes("M") ? "M" : p.sizes.length === 1 ? p.sizes[0] : "");
  const heart = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/></svg>`;

  function cardHTML(p, colorId) {
    const c = p.colors.find((x) => x.id === colorId) || p.colors[0];
    const saved = wish.includes(p.id);
    const oneSize = p.sizes.length === 1;
    return `<article class="pcard" data-card data-pid="${p.id}" data-color="${c.id}" data-tone="${c.tone}" ${oneSize ? `data-size="${esc(p.sizes[0])}"` : ""}>
      <div class="pcard-media" data-side="front">
        <div class="face face-front" data-face="front">${visual(p, c, "front")}</div>
        <div class="face face-back" data-face="back">${visual(p, c, "back")}</div>
        <a class="pcard-link" href="${esc(BC_URL.productIn(p.id, c.id))}" data-pdp-link tabindex="-1" aria-hidden="true"></a>
        <div class="pcard-top">
          <span class="tag">${esc(p.availability)}${p.status === "published" ? "" : p.status === "approved" ? " · Approved" : " · Draft"}</span>
          <button class="wish" data-wish aria-pressed="${saved}" aria-label="Save ${esc(p.name)}">${heart}</button>
        </div>
        <div class="pcard-bottom">
          <button class="flip" data-flip aria-label="Show back of ${esc(p.name)}">Back ↻</button>
          <button class="btn btn-light btn-sm md:hidden" data-quick-open aria-expanded="false">Quick add +</button>
        </div>
        <div class="pcard-quick" data-quick>
          <div class="flex items-center justify-between mb-2">
            <p class="mono text-muted">${oneSize ? "One size" : "Select size"}</p>
            <button class="icon-btn !w-9 !h-9 md:hidden" data-quick-close aria-label="Close quick add"><svg width="16" height="16"><use href="#i-close"/></svg></button>
          </div>
          <div class="flex flex-wrap gap-1.5" role="group" aria-label="Size">
            ${p.sizes.map((s) => `<button class="size" data-size-btn="${esc(s)}" aria-pressed="${oneSize}">${esc(s)}</button>`).join("")}
          </div>
          <button class="btn btn-lime w-full mt-3" data-add>Add to bag — ${money(p.price)}</button>
        </div>
      </div>
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h3 class="grotesk font-semibold text-[18px] leading-tight"><a href="${esc(BC_URL.productIn(p.id, c.id))}" class="hover:text-pop" data-pdp-link>${esc(p.name)}</a></h3>
          <p class="text-sm text-muted mt-1" data-color-name>${esc(c.name)} · ${p.colors.length} colour${p.colors.length > 1 ? "s" : ""}</p>
        </div>
        <p class="grotesk font-semibold text-[18px]">${money(p.price)}</p>
      </div>
      <div class="flex items-center gap-3 -mt-1" role="group" aria-label="Colour">
        ${p.colors.map((x) => `<button class="swatch" style="background:${x.hex}" data-swatch="${x.id}" aria-pressed="${x.id === c.id}" aria-label="${esc(x.name)}"></button>`).join("")}
      </div>
    </article>`;
  }

  function renderProducts(host, list, colorPref) {
    host.innerHTML = list.map((p) => cardHTML(p, colorPref && p.colors.some((c) => c.id === colorPref) ? colorPref : null)).join("");
  }

  const featuredHost = $('[data-products="featured"]');
  if (featuredHost) renderProducts(featuredHost, PRODUCTS.filter((p) => p.featured));

  // Card interactions (event delegation)
  document.addEventListener("click", (e) => {
    const card = e.target.closest("[data-card]");
    if (!card) return;
    const p = byId(card.dataset.pid);

    const sw = e.target.closest("[data-swatch]");
    if (sw) {
      const c = p.colors.find((x) => x.id === sw.dataset.swatch);
      card.dataset.color = c.id; card.dataset.tone = c.tone;
      $('[data-face="front"]', card).innerHTML = visual(p, c, "front");
      $('[data-face="back"]', card).innerHTML = visual(p, c, "back");
      $$("[data-swatch]", card).forEach((b) => b.setAttribute("aria-pressed", b === sw));
      $("[data-color-name]", card).textContent = `${c.name} · ${p.colors.length} colour${p.colors.length > 1 ? "s" : ""}`;
      $$("[data-pdp-link]", card).forEach((a) => { a.href = BC_URL.productIn(p.id, c.id); });
      return;
    }
    if (e.target.closest("[data-flip]")) {
      const m = $(".pcard-media", card); const back = m.dataset.side !== "back";
      m.dataset.side = back ? "back" : "front";
      e.target.closest("[data-flip]").textContent = back ? "Front ↻" : "Back ↻";
      return;
    }
    if (e.target.closest("[data-quick-open]")) { card.classList.add("is-quick"); e.target.closest("[data-quick-open]").setAttribute("aria-expanded", "true"); $("[data-size-btn]", card)?.focus(); return; }
    if (e.target.closest("[data-quick-close]")) { card.classList.remove("is-quick"); $("[data-quick-open]", card)?.setAttribute("aria-expanded", "false"); return; }
    const sz = e.target.closest("[data-size-btn]");
    if (sz) { card.dataset.size = sz.dataset.sizeBtn; $$("[data-size-btn]", card).forEach((b) => b.setAttribute("aria-pressed", b === sz)); return; }
    if (e.target.closest("[data-add]")) {
      if (!card.dataset.size) { toast("Pick a size first", "i-close"); $("[data-size-btn]", card)?.focus(); card.classList.add("is-quick"); return; }
      addToBag(p.id, card.dataset.color, card.dataset.size);
      card.classList.remove("is-quick");
      return;
    }
    if (e.target.closest("[data-wish]")) { toggleWish(p.id); return; }
  });

  /* ---------------- bag & wishlist ---------------- */
  function addToBag(pid, color, size, qty = 1, silent = false) {
    { const ap = byId(pid); if (ap && window.BC_AGENT_SAY) window.BC_AGENT_SAY("clerk", `Checked ${ap.name}: still a draft, supplier unconfirmed, nothing charged`); }
    const line = bag.find((l) => l.pid === pid && l.color === color && l.size === size);
    if (line) line.qty += qty; else bag.push({ pid, color, size, qty });
    store.set("bag", bag); renderBag();
    if (!silent) { const p = byId(pid); toast(`${p.name} · ${size} added to preview bag`); bump("[data-bag-count]"); }
  }
  function toggleWish(pid) {
    const on = !wish.includes(pid);
    wish = on ? [...wish, pid] : wish.filter((x) => x !== pid);
    store.set("wish", wish);
    $$(`[data-card][data-pid="${pid}"] [data-wish]`).forEach((b) => b.setAttribute("aria-pressed", on));
    renderWish(); toast(on ? `${byId(pid).name} saved` : "Removed from saved", on ? "i-heart" : "i-close");
    if (on) bump("[data-wish-count]");
  }
  function bump(sel) { if (reduced || !window.gsap) return; $$(sel).forEach((b) => gsap.fromTo(b, { scale: 1.6 }, { scale: 1, duration: 0.5, ease: "back.out(3)" })); }
  const colorOf = (p, id) => p.colors.find((c) => c.id === id) || p.colors[0];
  // Shared with pages.js (product page, CEO Tools)
  window.BC_SHOP = { addToBag, toggleWish, isWished: (pid) => wish.includes(pid), cardHTML, renderProducts, money, bump, toast: (m, i) => toast(m, i) };

  function renderBag() {
    const n = bag.reduce((s, l) => s + l.qty, 0);
    $$("[data-bag-count]").forEach((b) => { b.textContent = n; b.hidden = n === 0; });
    const host = $("[data-bag-items]"); if (!host) return;
    if (!bag.length) { host.innerHTML = `<div class="py-16 text-center"><p class="display text-4xl">Bag's empty.</p><p class="text-muted mt-2">The empire starts with one tee.</p><a href="${esc(BC_URL.shop)}" class="btn btn-lime mt-6">Shop Drop 001</a></div>`; }
    else host.innerHTML = bag.map((l, i) => { const p = byId(l.pid), c = colorOf(p, l.color); return `
      <div class="flex gap-4 py-4 border-b hairline">
        <a href="${esc(BC_URL.productIn(p.id, c.id))}" class="prod-thumb w-20 h-24 shrink-0 rounded-xl bg-surf-700 p-1.5" tabindex="-1" aria-hidden="true">${visual(p, c, "front")}</a>
        <div class="flex-1 min-w-0">
          <div class="flex justify-between gap-2"><p class="grotesk font-semibold leading-tight"><a class="prod-name" href="${esc(BC_URL.productIn(p.id, c.id))}">${esc(p.name)}</a></p><p class="grotesk font-semibold">${money(p.price * l.qty)}</p></div>
          <p class="text-sm text-muted mt-1">${esc(c.name)} · ${esc(l.size)}</p>
          <div class="flex items-center justify-between mt-3">
            <div class="inline-flex items-center border hairline rounded-full">
              <button class="icon-btn !w-10 !h-10" data-qty="-1" data-line="${i}" aria-label="Decrease quantity"><svg width="16" height="16"><use href="#i-minus"/></svg></button>
              <span class="w-6 text-center grotesk" aria-live="polite">${l.qty}</span>
              <button class="icon-btn !w-10 !h-10" data-qty="1" data-line="${i}" aria-label="Increase quantity"><svg width="16" height="16"><use href="#i-plus"/></svg></button>
            </div>
            <button class="text-sm text-muted underline underline-offset-4 hover:text-fg min-h-[44px]" data-remove="${i}">Remove</button>
          </div>
        </div>
      </div>`; }).join("");
    $("[data-bag-subtotal]").textContent = money(bag.reduce((s, l) => s + byId(l.pid).price * l.qty, 0));
  }
  function renderWish() {
    $$("[data-wish-count]").forEach((b) => { b.textContent = wish.length; b.hidden = wish.length === 0; });
    const host = $("[data-wish-items]"); if (!host) return;
    host.innerHTML = wish.length ? wish.map((id) => { const p = byId(id), c = p.colors[0]; return `
      <div class="flex gap-4 py-4 border-b hairline items-center">
        <a href="${esc(BC_URL.productIn(p.id, c.id))}" class="prod-thumb w-20 h-24 shrink-0 rounded-xl bg-surf-700 p-1.5" tabindex="-1" aria-hidden="true">${visual(p, c, "front")}</a>
        <div class="flex-1"><p class="grotesk font-semibold"><a class="prod-name" href="${esc(BC_URL.productIn(p.id, c.id))}">${esc(p.name)}</a></p><p class="text-sm text-muted">${money(p.price)} · ${esc(p.availability)}</p></div>
        <button class="icon-btn" data-unwish="${id}" aria-label="Remove ${esc(p.name)} from saved"><svg width="18" height="18"><use href="#i-close"/></svg></button>
      </div>`; }).join("")
      : `<div class="py-16 text-center"><p class="display text-4xl">Nothing saved.</p><p class="text-muted mt-2">Tap the heart on any piece to keep it here.</p></div>`;
  }
  document.addEventListener("click", (e) => {
    const q = e.target.closest("[data-qty]");
    if (q) { const l = bag[+q.dataset.line]; l.qty = Math.max(0, l.qty + +q.dataset.qty); if (!l.qty) bag.splice(+q.dataset.line, 1); store.set("bag", bag); renderBag(); return; }
    const r = e.target.closest("[data-remove]");
    if (r) { bag.splice(+r.dataset.remove, 1); store.set("bag", bag); renderBag(); return; }
    const u = e.target.closest("[data-unwish]");
    if (u) { toggleWish(u.dataset.unwish); return; }
    if (e.target.closest("[data-checkout]")) { toast("Checkout is disabled in the preview — no payments are processed", "i-close"); return; }
    if (e.target.closest("[data-discord]")) { e.preventDefault(); toast("Discord opens with Drop 001", "i-bolt"); }
  });

  /* ---------------- drawers, menu, info ---------------- */
  let lastFocus = null;
  const scrim = $("[data-scrim]");
  function openLayer(el) {
    lastFocus = document.activeElement;
    el.hidden = false; scrim.hidden = false;
    requestAnimationFrame(() => { el.classList.add("is-open"); scrim.classList.add("is-open"); });
    document.documentElement.style.overflow = "hidden";
    setTimeout(() => $("[data-drawer-close], [data-menu-close]", el)?.focus(), 60);
  }
  function closeLayers() {
    $$(".drawer.is-open, .menu-sheet.is-open").forEach((el) => { el.classList.remove("is-open"); setTimeout(() => { el.hidden = true; }, 450); });
    scrim.classList.remove("is-open"); setTimeout(() => { scrim.hidden = true; }, 300);
    document.documentElement.style.overflow = "";
    $("[data-menu-open]")?.setAttribute("aria-expanded", "false");
    lastFocus?.focus?.();
  }
  document.addEventListener("click", (e) => {
    const o = e.target.closest("[data-drawer-open]");
    if (o) { closeLayersQuick(); openLayer($(`[data-drawer="${o.dataset.drawerOpen}"]`)); return; }
    if (e.target.closest("[data-drawer-close], [data-menu-close], [data-scrim]")) { closeLayers(); return; }
    if (e.target.closest("[data-menu-open]")) { openLayer($("[data-menu]")); $("[data-menu-open]").setAttribute("aria-expanded", "true"); return; }
    if (e.target.closest("[data-menu] nav a")) { closeLayers(); return; }
    const pol = e.target.closest("[data-policy]");
    if (pol) { e.preventDefault(); showInfo(pol.dataset.policy); return; }
    if (e.target.closest("[data-account]")) { closeLayersQuick(); showInfo("account"); }
  });
  function closeLayersQuick() { $$(".drawer.is-open, .menu-sheet.is-open").forEach((el) => { el.classList.remove("is-open"); el.hidden = true; }); }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeLayers(); $$(".pcard.is-quick").forEach((c) => c.classList.remove("is-quick")); } });

  const DRAFT = `<p class="tag tag-demo self-start">Draft — finalise with counsel and supplier before launch</p>`;
  const INFO = {
    size: ["Size guide", `${DRAFT}<p>Placeholder measurements for a classic-fit heavyweight tee. Replace with the chosen supplier blank's spec sheet before publishing.</p>
      <div class="overflow-x-auto"><table class="w-full text-sm grotesk"><thead><tr class="text-muted text-left"><th class="py-2">Size</th><th>Chest (in)</th><th>Length (in)</th></tr></thead><tbody>
      ${[["XS", 34, 27], ["S", 37, 28], ["M", 40, 29], ["L", 43, 30], ["XL", 46, 31], ["2XL", 49, 32], ["3XL", 52, 33]].map((r) => `<tr class="border-t hairline"><td class="py-2">${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("")}</tbody></table></div>`],
    shipping: ["Shipping", `${DRAFT}<p>Items are printed on demand by our fulfilment partner once supplier availability is confirmed. Production and shipping times will be published per region before checkout opens.</p>`],
    returns: ["Returns", `${DRAFT}<p>Print-on-demand items are made to order. Our returns and exchange policy (including damaged or misprinted items) will be published before the first sale.</p>`],
    tracking: ["Order tracking", `${DRAFT}<p>Every order will get a confirmation email and a tracking link from WooCommerce once it ships. No orders exist yet — this is a preview.</p>`],
    privacy: ["Privacy", `${DRAFT}<p>This preview stores your bag, saved items and CEO Mode setting only in your own browser. Nothing is sent to a server. The email form does not transmit or store anything in this build.</p>`],
    terms: ["Terms", `${DRAFT}<p>Terms and conditions will be finalised before launch. Products shown are draft concepts and are not offered for sale.</p>`],
    account: ["Account", `<p>Customer accounts arrive with the WooCommerce build (Phase Three). Guest checkout will always be available.</p><p class="text-muted">Founder? The secure CEO Command Center is Phase Four — administrator-only.</p>`],
  };
  function showInfo(key) {
    const [t, b] = INFO[key]; $("[data-info-title]").textContent = t; $("[data-info-body]").innerHTML = b;
    openLayer($('[data-drawer="info"]'));
  }

  /* ---------------- CEO MODE ---------------- */
  const root = document.documentElement;
  // CEO Mode opens the Agent Floor (agents.js). Nothing here simulates activity.
  function setCeo(on, announce = true) {
    root.classList.toggle("ceo-mode", on);
    $$("[data-ceo-toggle]").forEach((b) => b.setAttribute("aria-checked", on));
    store.set("ceo", on ? 1 : 0);
    try { localStorage.setItem("bc.ceo", on ? "1" : "0"); } catch { /* ignore */ }
    if (on && announce) toast("CEO MODE ON · Agent Floor open", "i-bolt");
  }
  window.BC_SET_CEO = setCeo;
  document.addEventListener("click", (e) => { if (e.target.closest("[data-ceo-toggle]")) setCeo(!root.classList.contains("ceo-mode")); });
  setCeo(root.classList.contains("ceo-mode"), false);

  /* ---------------- rails ---------------- */
  function railStep(rail, dir) { const card = rail.firstElementChild; const w = card ? card.getBoundingClientRect().width + 16 : rail.clientWidth * 0.8; rail.scrollBy({ left: dir * w, behavior: reduced ? "auto" : "smooth" }); }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rail-prev], [data-rail-next]"); if (!b) return;
    const name = b.dataset.railPrev || b.dataset.railNext; railStep($(`[data-rail="${name}"]`), b.dataset.railNext ? 1 : -1);
  });
  $$("[data-rail]").forEach((r) => r.addEventListener("keydown", (e) => { if (e.target !== r) return; if (e.key === "ArrowRight") { e.preventDefault(); railStep(r, 1); } if (e.key === "ArrowLeft") { e.preventDefault(); railStep(r, -1); } }));

  /* ======================= HOME-ONLY MODULES ============================ */
  if (page === "home") {
    // Hero art + simulated notifications
    const saveData = navigator.connection && navigator.connection.saveData;
    const heroArt = $("[data-hero-art]");
    if (heroArt) heroArt.innerHTML = IMG.heroVideo && IMG.hero && !reduced && !saveData
      ? `<video class="w-full h-full object-cover" src="${esc(IMG.heroVideo)}" poster="${esc(IMG.hero)}" autoplay muted loop playsinline preload="metadata" aria-label="Founder in a robe sitting in an empty clawfoot bathtub, smiling at a smartphone (AI-generated campaign loop)"></video>`
      : IMG.hero ? photo(IMG.hero, "Founder in a robe and cap sitting in an empty clawfoot bathtub, checking a smartphone (AI-generated campaign image)", "hero-photo", true) : SC.hero();
    const NOTIFS = [
      ["▲", "New order", "Executive Tee · Obsidian · M · $35"],
      ["02", "Marketing Agent", "12 hook variations ready for review"],
      ["✓", "Workflow", "Design → mockup → awaiting your approval"],
      ["04", "Fulfillment Agent", "Supplier check pending confirmation"],
      ["$", "Finance Agent", "Margin estimate updated (estimate)"],
      ["01", "Design Agent", "3 Drop 002 concepts drafted"],
    ];
    const notifHTML = ([i, t, b]) => `<span class="notif-icon">${esc(i)}</span><span class="min-w-0"><span class="flex items-center gap-2"><b class="grotesk">${esc(t)}</b><span class="mono !text-[12px] text-pop">Demo</span></span><span class="block text-muted">${esc(b)}</span></span>`;
    const slots = $$("[data-notif]"); let ni = 0;
    slots.forEach((s, k) => { s.innerHTML = notifHTML(NOTIFS[k]); });
    if (!reduced && slots.length) setInterval(() => {
      const s = slots[ni % slots.length]; const next = NOTIFS[(ni + slots.length) % NOTIFS.length]; ni++;
      s.style.transition = "opacity .35s, transform .35s"; s.style.opacity = "0"; s.style.transform = "translateY(8px)";
      setTimeout(() => { s.innerHTML = notifHTML(next); s.style.opacity = "1"; s.style.transform = "none"; }, 380);
    }, 3200);

    // Office selector
    const tabs = $("[data-office-tabs]");
    tabs.innerHTML = OFFICES.map((o, i) => `<button class="chip" role="tab" id="tab-${o.id}" aria-selected="${i === 0}" aria-controls="office-panel" data-office="${o.id}" tabindex="${i === 0 ? 0 : -1}"><svg width="16" height="16" aria-hidden="true"><use href="#i-pin"/></svg>${esc(o.label)}</button>`).join("");
    $("[data-office-panel]").id = "office-panel";
    let office = null;
    function selectOffice(id, focus = false) {
      const o = OFFICES.find((x) => x.id === id); if (!o || office === id) return; office = id;
      $$("[data-office]", tabs).forEach((t) => { const on = t.dataset.office === id; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
      $("[data-office-panel]").setAttribute("aria-labelledby", `tab-${id}`);
      const host = $("[data-office-stage]"); const old = $$(".office-scene", host);
      const scene = document.createElement("div"); scene.className = "office-scene"; scene.style.opacity = "0"; scene.innerHTML = IMG.office[id] ? photo(IMG.office[id], `${o.label} office (AI-generated campaign image)`) : SC.office(id);
      old[old.length - 1].after(scene);
      requestAnimationFrame(() => requestAnimationFrame(() => { scene.style.opacity = "1"; }));
      setTimeout(() => old.forEach((x) => x.remove()), 750);
      const set = (sel, v) => { $(sel).textContent = v; };
      set("[data-office-status]", `> ${o.status}`); set("[data-office-slogan]", o.slogan); set("[data-office-sub]", o.sub);
      const items = o.outfit.map(byId);
      $("[data-office-outfit]").innerHTML = items.map((p) => { const c = p.colors[0]; return `<a href="${esc(BC_URL.productIn(p.id, c.id))}" class="block group"><div class="aspect-[4/5] rounded-xl ${c.tone === "light" ? "bg-surf-700" : "bg-surf-700"} p-2 transition-transform group-hover:-translate-y-1">${visual(p, c, "front")}</div><p class="text-[14px] leading-tight mt-2 grotesk font-medium">${esc(p.name)}</p><p class="text-[14px] text-muted">${money(p.price)}</p></a>`; }).join("");
      set("[data-office-total]", `${items.length} pieces · ${money(items.reduce((s, p) => s + p.price, 0))}`);
      if (!reduced && window.gsap) gsap.fromTo("[data-office-panel] > *", { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.08, ease: "expo.out" });
    }
    tabs.addEventListener("click", (e) => { const t = e.target.closest("[data-office]"); if (t) selectOffice(t.dataset.office); });
    tabs.addEventListener("keydown", (e) => {
      const i = OFFICES.findIndex((o) => o.id === office);
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); const n = (i + (e.key === "ArrowRight" ? 1 : -1) + OFFICES.length) % OFFICES.length; selectOffice(OFFICES[n].id, true); }
    });
    $("[data-office-add]").addEventListener("click", () => {
      const o = OFFICES.find((x) => x.id === office);
      o.outfit.forEach((id) => { const p = byId(id); addToBag(id, p.colors[0].id, defaultSize(p) || p.sizes[0], 1, true); });
      toast(`${o.label} fit added · size M where available — adjust in bag`); bump("[data-bag-count]");
    });
    selectOffice(OFFICES[0].id);

    // Agents
    $("[data-agents]").innerHTML = AGENTS.map((a) => `<div class="agent-node" data-agent="${a.id}">
      <div class="flex items-center justify-between gap-2 mb-2">
        <span class="flex items-center gap-2.5"><span class="grid place-items-center w-9 h-9 rounded-[10px] bg-pop text-canvas font-bold">${esc(a.glyph)}</span><span><span class="block mono !text-[12px] text-muted">Agent ${a.n}</span><span class="block grotesk font-semibold leading-tight">${esc(a.name)}</span></span></span>
        <span class="mono !text-[12px] text-pop flex items-center gap-1.5"><span class="dot"></span>demo</span>
      </div>
      <p class="agent-log" data-log>› ${a.logs[0]}</p>
    </div>`).join("");
    if (!reduced) {
      let k = 0;
      setInterval(() => {
        const a = AGENTS[k % AGENTS.length]; const el = $(`[data-agent="${a.id}"] [data-log]`);
        const step = (Math.floor(k / AGENTS.length) + 1) % a.logs.length; k++;
        el.style.opacity = "0"; setTimeout(() => { el.innerHTML = `› ${a.logs[step]}`; el.style.transition = "opacity .4s"; el.style.opacity = "1"; }, 250);
      }, 1100);
    }
    const g100 = $("[data-grid100]");
    g100.innerHTML = Array.from({ length: 100 }, (_, i) => `<span class="${i === 0 ? "human" : Math.random() < 0.4 ? "on" : ""}"></span>`).join("");
    if (!reduced) setInterval(() => { const cells = g100.children; for (let i = 0; i < 6; i++) { const c = cells[1 + Math.floor(Math.random() * 99)]; c.classList.toggle("on"); } }, 450);

    // Shop the look
    const lookTabs = $("[data-look-tabs]");
    lookTabs.innerHTML = LOOKS.map((l, i) => `<button class="chip" role="tab" aria-selected="${i === 0}" data-look="${l.id}">${String(i + 1).padStart(2, "0")}</button>`).join("");
    let look = LOOKS[0];
    function renderLook(l) {
      look = l;
      $$("[data-look]", lookTabs).forEach((t) => t.setAttribute("aria-selected", t.dataset.look === l.id));
      const [main, ...rest] = l.items;
      const piece = (it, cls) => { const p = byId(it.id), c = colorOf(p, it.color); return `<div class="absolute ${cls}">${visual(p, c, "front")}</div>`; };
      const lp = IMG.look[l.id];
      const pos = (it) => (lp && it.px != null ? [it.px, it.py] : [it.x, it.y]);
      $("[data-look-stage]").innerHTML = lp ? `
        ${photo(lp, `${l.name} (AI-generated lookbook image)`, "absolute inset-0 look-photo")}
        <span class="absolute left-4 bottom-4 mono text-fg/80 bg-canvas/50 backdrop-blur px-2 py-1 rounded-md">${esc(l.name)} · AI lookbook render · draft</span>
        ${l.items.map((it, i) => `<button class="hotspot" style="left:${pos(it)[0]}%;top:${pos(it)[1]}%" data-hot="${i}" aria-expanded="false" aria-label="Show ${esc(byId(it.id).name)}"><span>+</span></button>`).join("")}
        <div class="absolute z-10 hidden w-[min(260px,80%)] p-3 rounded-2xl bg-canvas/90 backdrop-blur border hairline" data-pop></div>` : `
        <div class="absolute inset-0" style="background:radial-gradient(80% 60% at 35% 40%,#efeee8,transparent 70%),repeating-linear-gradient(0deg,rgba(9,9,9,.04) 0 1px,transparent 1px 56px),repeating-linear-gradient(90deg,rgba(9,9,9,.04) 0 1px,transparent 1px 56px)"></div>
        ${piece(main, "left-[2%] top-[7%] w-[60%] drop-shadow-[0_30px_30px_rgba(0,0,0,.35)] -rotate-3")}
        ${piece(rest[0], "right-[4%] top-[3%] w-[36%] drop-shadow-[0_20px_20px_rgba(0,0,0,.3)] rotate-6")}
        ${rest[1] ? piece(rest[1], "right-[2%] bottom-[2%] w-[40%] drop-shadow-[0_20px_20px_rgba(0,0,0,.3)] rotate-[-4deg]") : ""}
        <span class="absolute left-4 bottom-4 mono text-canvas/70">${esc(l.name)} · flat lay · mockups</span>
        ${l.items.map((it, i) => `<button class="hotspot" style="left:${it.x}%;top:${it.y}%" data-hot="${i}" aria-expanded="false" aria-label="Show ${esc(byId(it.id).name)}"><span>+</span></button>`).join("")}
        <div class="absolute z-10 hidden w-[min(260px,80%)] p-3 rounded-2xl bg-canvas/90 backdrop-blur border hairline" data-pop></div>`;
      $("[data-look-name]").textContent = l.name;
      $("[data-look-note]").textContent = l.note;
      $("[data-look-items]").innerHTML = l.items.map((it, i) => { const p = byId(it.id), c = colorOf(p, it.color); return `<li class="flex items-center gap-3 p-2 rounded-2xl border hairline" data-look-item="${i}">
        <a href="${esc(BC_URL.productIn(p.id, c.id))}" class="prod-thumb w-16 h-20 shrink-0 rounded-xl bg-surf-700 p-1" tabindex="-1" aria-hidden="true">${visual(p, c, "front")}</a>
        <div class="flex-1 min-w-0"><p class="grotesk font-semibold leading-tight"><a class="prod-name" href="${esc(BC_URL.productIn(p.id, c.id))}">${esc(p.name)}</a></p><p class="text-sm text-muted">${esc(c.name)} · ${esc(defaultSize(p) || p.sizes[0])}</p></div>
        <p class="grotesk font-semibold pr-2">${money(p.price)}</p></li>`; }).join("");
      $("[data-look-total]").textContent = money(l.items.reduce((s, it) => s + byId(it.id).price, 0));
    }
    lookTabs.addEventListener("click", (e) => { const t = e.target.closest("[data-look]"); if (t) renderLook(LOOKS.find((l) => l.id === t.dataset.look)); });
    $("[data-look-stage]").addEventListener("click", (e) => {
      const h = e.target.closest("[data-hot]"); const pop = $("[data-pop]");
      if (e.target.closest("[data-pop-add]")) { const it = look.items[+e.target.closest("[data-pop-add]").dataset.popAdd]; const p = byId(it.id); addToBag(it.id, it.color, defaultSize(p) || p.sizes[0]); return; }
      $$("[data-hot]").forEach((b) => b.setAttribute("aria-expanded", b === h && b.getAttribute("aria-expanded") !== "true"));
      $$("[data-look-item]").forEach((li) => li.classList.remove("!border-pop"));
      if (!h || h.getAttribute("aria-expanded") !== "true") { pop.classList.add("hidden"); return; }
      const it = look.items[+h.dataset.hot]; const p = byId(it.id), c = colorOf(p, it.color);
      pop.innerHTML = `<p class="mono text-muted">${esc(c.name)}</p><p class="grotesk font-semibold mt-1"><a class="prod-name" href="${esc(BC_URL.productIn(p.id, c.id))}">${esc(p.name)} →</a></p><p class="text-sm text-muted">${esc(p.tagline)}</p><div class="flex items-center justify-between mt-3"><span class="grotesk font-semibold">${money(p.price)}</span><button class="btn btn-lime btn-sm" data-pop-add="${h.dataset.hot}">Add · ${esc(defaultSize(p) || p.sizes[0])}</button></div>`;
      const [hx, hy] = IMG.look[look.id] && it.px != null ? [it.px, it.py] : [it.x, it.y]; pop.style.left = `${Math.min(hx, 55)}%`; pop.style.top = `${Math.min(hy + 6, 62)}%`; pop.classList.remove("hidden");
      $(`[data-look-item="${h.dataset.hot}"]`).classList.add("!border-pop");
    });
    $("[data-look-add]").addEventListener("click", () => { look.items.forEach((it) => { const p = byId(it.id); addToBag(it.id, it.color, defaultSize(p) || p.sizes[0], 1, true); }); toast(`${look.name.split(" — ")[0]} added · size M where available`); bump("[data-bag-count]"); });
    renderLook(LOOKS[0]);

    // Tools teaser outfit preview
    const to = $("[data-tools-outfit]");
    if (to) to.innerHTML = ["ceo-mode-hoodie", "powered-by-prompts-tee", "ceo-mode-cap"].map((id, i) => { const p = byId(id); const c = i === 2 ? COLORS.lime : p.colors[0]; return `<a href="${esc(BC_URL.productIn(p.id, c.id))}" class="prod-thumb rounded-xl bg-surf-800 p-1.5 grid place-items-center" aria-label="${esc(p.name)} in ${esc(c.name)}">${visual(p, c, "front")}</a>`; }).join("");

    // Feed
    $("[data-feed]").innerHTML = FEED.map((f, i) => `<article class="feed-card ${f.feature ? "md:col-span-2 lg:row-span-2" : i >= 5 ? "lg:col-span-2" : ""}" data-reveal>
      <a href="#feed" class="feed-cover block ${f.feature ? "lg:aspect-[4/3.6]" : i >= 5 ? "lg:aspect-[2/1]" : ""}" aria-label="${esc(f.title)} (concept)" data-feed-link>${IMG.feed[i + 1] ? photo(IMG.feed[i + 1], `${f.cat} (AI-generated illustration)`, "feed-photo") : SC.cover(f.art, f.cat)}<span class="tag absolute left-3 top-3">${esc(f.cat)}</span></a>
      <div><p class="mono text-muted">${f.mins} min read · Concept</p>
      <h3 class="grotesk font-semibold mt-2 ${f.feature ? "text-3xl sm:text-4xl leading-[1.05]" : "text-xl leading-tight"}">${esc(f.title)}</h3>
      <p class="text-muted mt-2 ${f.feature ? "text-lg" : ""}">${esc(f.dek)}</p></div>
    </article>`).join("");
    document.addEventListener("click", (e) => { if (e.target.closest("[data-feed-link]")) { e.preventDefault(); toast("Story in development — CEO Culture launches with Drop 001", "i-bolt"); } });

    // Community signup (no data leaves the browser in the preview)
    $("[data-signup]").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = $("#signup-email"); const msg = $("[data-signup-msg]");
      const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.value.trim());
      input.setAttribute("aria-invalid", !ok);
      msg.textContent = ok ? "You're on the list (preview) — nothing was sent or stored. Real signups go live with the WordPress build." : "That email doesn't look right — try again.";
      if (ok) { input.value = ""; toast("Welcome to the executive class (preview)", "i-star"); }
    });
  }

  /* ======================= SHOP PAGE ==================================== */
  if (page === "shop") {
    const host = $('[data-products="all"]');
    const typeBox = $("[data-filter-type]"); const colorBox = $("[data-filter-color]"); const sortSel = $("[data-sort]");
    const colorIds = ["obsidian", "porcelain", "chrome", "bone", "lime"];
    colorBox.innerHTML = colorIds.map((id) => `<button class="swatch" style="background:${COLORS[id].hex}" data-fcolor="${id}" aria-pressed="false" aria-label="Show ${esc(COLORS[id].name)} only"></button>`).join("");
    const st = { type: "all", color: null, sort: "featured" };
    const fromHash = () => { const h = location.hash.slice(1); if (["tee", "hoodie", "robe", "cap"].includes(h)) st.type = h; else if (h === "" || h === "all" || h === "collections") st.type = "all"; };
    function apply() {
      $$("[data-type]", typeBox).forEach((b) => b.setAttribute("aria-pressed", b.dataset.type === st.type));
      $$("[data-fcolor]", colorBox).forEach((b) => b.setAttribute("aria-pressed", b.dataset.fcolor === st.color));
      let list = PRODUCTS.filter((p) => (st.type === "all" || p.type === st.type) && (!st.color || p.colors.some((c) => c.id === st.color)));
      if (st.sort === "price-asc") list = [...list].sort((a, b) => a.price - b.price);
      if (st.sort === "price-desc") list = [...list].sort((a, b) => b.price - a.price);
      if (st.sort === "name") list = [...list].sort((a, b) => a.name.localeCompare(b.name));
      renderProducts(host, list, st.color);
      $("[data-result-count]").textContent = `${list.length} pre-release piece${list.length === 1 ? "" : "s"}${st.color ? ` in ${COLORS[st.color].name}` : ""}`;
      if (!list.length) host.innerHTML = `<p class="col-span-full text-muted">Nothing in that combination yet.</p>`;
      revealCards();
    }
    typeBox.addEventListener("click", (e) => { const b = e.target.closest("[data-type]"); if (!b) return; st.type = b.dataset.type; history.replaceState(null, "", st.type === "all" ? location.pathname : `#${st.type}`); apply(); });
    colorBox.addEventListener("click", (e) => { const b = e.target.closest("[data-fcolor]"); if (!b) return; st.color = st.color === b.dataset.fcolor ? null : b.dataset.fcolor; apply(); });
    sortSel.addEventListener("change", () => { st.sort = sortSel.value; apply(); });
    addEventListener("hashchange", () => { fromHash(); apply(); });
    fromHash(); apply();
    if (location.hash === "#collections") $("#collections").scrollIntoView();
  }

  /* ---------------- nav state ---------------- */
  $$("[data-nav]").forEach((a) => { if ((page === "shop" && a.dataset.nav === "shop") || (page === "studio" && a.dataset.nav === "studio") || ((page === "tools" || page === "radar") && a.dataset.nav === "tools") || (page === "product" && a.dataset.nav === "shop")) a.setAttribute("aria-current", "page"); });
  $$("[data-tab]").forEach((a) => { if (a.dataset.tab === page) a.classList.add("is-active"); });

  renderBag(); renderWish();

  /* ---------------- motion (GSAP, progressive) ---------------- */
  function revealCards() {
    if (reduced || !window.gsap || page !== "shop") return;
    gsap.fromTo('[data-products="all"] .pcard', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.04, ease: "expo.out" });
  }
  function motion() {
    if (reduced || !window.gsap) { root.classList.remove("js-motion"); return; }
    if (window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
    if (page === "home") gsap.from("[data-hero-in]:not(h1)", { y: 40, opacity: 0, duration: 1.1, stagger: 0.09, ease: "expo.out", delay: 0.05 });
    if (page === "home" && $("[data-hero-art]")) gsap.from("[data-hero-art]", { scale: 1.06, opacity: 0, duration: 1.4, ease: "expo.out" });
    if (window.ScrollTrigger) {
      ScrollTrigger.batch("[data-reveal]", { start: "top 88%", once: true, onEnter: (els) => gsap.to(els, { y: 0, opacity: 1, duration: 0.9, stagger: 0.08, ease: "expo.out" }) });
      const art = $("[data-hero-art] img, [data-hero-art] video, [data-hero-art] svg");
      if (art) gsap.to(art, { yPercent: 6, ease: "none", scrollTrigger: { trigger: "[data-hero-art]", start: "top top", end: "bottom top", scrub: true } });
    } else root.classList.remove("js-motion");
    revealCards();
  }
  if (document.readyState === "complete") motion(); else addEventListener("load", motion);

  /* ---------------- headline fit guard ----------------
     Display words never break, so on very narrow phones a long word (e.g. "INTELLIGENCE.")
     can be wider than the screen. Shrink only those headlines, only as far as needed. */
  const fitHeads = () => $$(".display, .manifesto-line").forEach((h) => {
    if (h.closest("[data-kinetic]")) return; // the hero fits itself (motion.js)
    h.style.fontSize = "";
    for (let i = 0; i < 14 && h.scrollWidth > h.clientWidth + 1; i++) h.style.fontSize = `${parseFloat(getComputedStyle(h).fontSize) * 0.95}px`;
  });
  let fitT = 0;
  addEventListener("resize", () => { clearTimeout(fitT); fitT = setTimeout(fitHeads, 120); }, { passive: true });
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(fitHeads);
}
