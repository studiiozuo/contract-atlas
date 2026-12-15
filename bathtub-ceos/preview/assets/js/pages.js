/* ==========================================================================
   BATHTUB CEOs — Phase Two pages: product detail (product.html?id=…) and
   CEO Tools outfit builder (home + tools.html).
   Everything runs in the browser. Products stay drafts: no stock claims,
   prices are planned retail, and the bag is a local preview.
   ========================================================================== */
(() => {
  const page = document.body.dataset.page;
  if (page !== "product" && !document.querySelector("[data-fit-slots]")) return;
  const { PRODUCTS, OFFICES, byId } = window.BC_DATA;
  const { visual, mockupSVG, photoOf, esc } = window.BC_MOCKUPS;
  const SHOP = window.BC_SHOP;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const money = (n) => `$${n.toFixed(0)}`;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TYPE = { tee: "Tee", hoodie: "Hoodie", robe: "Bathrobe", cap: "Cap" };
  const defaultSize = (p) => (p.sizes.includes("M") ? "M" : p.sizes.length === 1 ? p.sizes[0] : p.sizes[0]);

  /* ======================================================================
     PRODUCT DETAIL
     ====================================================================== */
  if (page === "product") {
    const id = document.querySelector("[data-pdp]")?.dataset.pdpId || new URLSearchParams(location.search).get("id");
    const p = byId(id) || null;
    const main = $("[data-pdp]");
    if (!p) {
      main.innerHTML = `<section class="wrap py-24 text-center"><p class="kicker mb-4">404 · Not in Drop 001</p><h1 class="display display-md">That piece isn't in the drop.</h1><a class="btn btn-lime mt-8" href="${esc(BC_URL.shop)}">Back to the shop</a></section>`;
      return;
    }

    // Plan-level copy: targets for the supplier brief, not confirmed specs.
    const DETAILS = {
      tee: ["Heavyweight cotton tee — target ~240 gsm", "Boxy, dropped-shoulder fit. Size down for a regular fit", "Front + back print from separate vector artwork", "Fabric, weight and print method confirmed with the supplier before launch"],
      hoodie: ["Brushed fleece hoodie — target ~400 gsm", "Relaxed fit, double-layer hood, kangaroo pocket", "Front + back print from separate vector artwork", "Fabric, weight and print method confirmed with the supplier before launch"],
      robe: ["Plush waffle-terry bathrobe — target spec", "Shawl collar, two patch pockets, tie belt", "Embroidered chest mark + back print", "Material and decoration method confirmed with the supplier before launch"],
      cap: ["Six-panel unstructured cotton twill cap — target spec", "Curved brim, adjustable strap", "Embroidered front, small back mark", "Material and decoration method confirmed with the supplier before launch"],
    };
    const SIZE_ROWS = {
      tee: { cols: ["Size", "Chest width", "Length"], rows: [["XS", 50, 68], ["S", 53, 70], ["M", 56, 72], ["L", 59, 74], ["XL", 62, 76], ["2XL", 65, 78], ["3XL", 68, 80]] },
      hoodie: { cols: ["Size", "Chest width", "Length"], rows: [["S", 58, 68], ["M", 61, 70], ["L", 64, 72], ["XL", 67, 74], ["2XL", 70, 76], ["3XL", 73, 78]] },
      robe: { cols: ["Size", "Fits chest", "Length"], rows: [["S/M", "86–102", 115], ["L/XL", "104–122", 120]] },
      cap: { cols: ["Size", "Head circumference", "Adjust"], rows: [["One size", "56–60", "Strap"]] },
    };

    const st = { color: p.colors[0].id, size: p.sizes.length === 1 ? p.sizes[0] : "", qty: 1, side: "front" };
    const qsColor = new URLSearchParams(location.search).get("color");
    if (qsColor && p.colors.some((c) => c.id === qsColor)) st.color = qsColor;
    const col = () => p.colors.find((c) => c.id === st.color) || p.colors[0];

    document.title = `${p.name} — BATHTUB CEOs`;
    $("[data-pdp-crumb]").textContent = p.name;
    $("[data-pdp-name]").textContent = p.name;
    $("[data-pdp-tagline]").textContent = p.tagline;
    $("[data-pdp-price]").textContent = money(p.price);
    $("[data-pdp-type]").textContent = TYPE[p.type];
    const live = p.status === "published", sup = p.supplier === "validated";
    $("[data-pdp-badge]").textContent = live ? p.availability : `${p.availability} · Draft`;
    const supTag = $("[data-pdp-supplier]"); supTag.textContent = sup ? "Supplier confirmed" : "Supplier unconfirmed"; supTag.classList.toggle("tag-warn", !sup);
    if (live) $("[data-pdp-price-note]").textContent = "Approved price";
    if (live) $("[data-pdp-notice]").innerHTML = "<b>Approved by the founder.</b> Ordering opens soon. The preview bag is local to this browser — nothing is charged or reserved.";
    $("[data-pdp-details]").innerHTML = `<ul>${DETAILS[p.type].map((d) => `<li>${esc(d)}</li>`).join("")}</ul><p class="fine text-muted mt-3">Targets for the supplier brief — not verified specs.</p>`;
    const T = SIZE_ROWS[p.type];
    $("[data-pdp-sizetable]").innerHTML = `<table class="size-table"><thead><tr>${T.cols.map((c) => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>${T.rows.map((r) => `<tr>${r.map((v, i) => (i ? `<td>${v}${typeof v === "number" ? " cm" : i === 1 && p.type !== "cap" ? " cm" : ""}</td>` : `<th scope="row" class="!text-fg !text-[14px]">${v}</th>`)).join("")}</tr>`).join("")}</tbody></table><p class="fine text-muted mt-3">Estimated garment measurements, ±2 cm. Final chart comes from the confirmed supplier blank.</p>`;
    $("[data-pdp-meta]").innerHTML = [["SKU", p.sku], ["Status", live ? "Approved · live" : "Draft — awaiting approval"], ["Supplier", sup ? "Confirmed" : "Unconfirmed"], ["Availability", p.availability]].map(([k, v]) => `<dt>${k}</dt><dd class="text-fg">${esc(v)}</dd>`).join("");
    $("[data-pdp-bar-name]").textContent = p.name;

    const stage = $("[data-pdp-stage]");
    function renderGallery() {
      const c = col();
      stage.dataset.tone = c.tone;
      $('[data-pdp-face="front"]').innerHTML = visual(p, c, "front");
      $('[data-pdp-face="back"]').innerHTML = visual(p, c, "back");
      const isPhoto = /<img/.test($('[data-pdp-face="front"]').innerHTML);
      $("[data-pdp-render]").textContent = isPhoto ? "AI mockup render · draft artwork" : "Vector mockup · draft artwork";
      $("[data-pdp-thumbs]").innerHTML = ["front", "back"].map((s) => `<button class="pdp-thumb" data-pdp-view="${s}" aria-pressed="${st.side === s}" aria-label="Show ${s}"><div>${visual(p, c, s)}</div><span>${s}</span></button>`).join("");
      $("[data-pdp-color-name]").textContent = c.name;
      $$("[data-pdp-colors] .swatch").forEach((b) => b.setAttribute("aria-pressed", b.dataset.c === c.id));
      $("[data-pdp-bar-meta]").textContent = `${c.name} · ${st.size || "pick a size"} · ${money(p.price)}`;
    }
    function setSide(s) {
      st.side = s; stage.dataset.side = s;
      $("[data-pdp-flip]").textContent = s === "back" ? "Front ↻" : "Back ↻";
      $("[data-pdp-flip]").setAttribute("aria-label", s === "back" ? "Show front" : "Show back");
      $$("[data-pdp-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.pdpView === s));
    }
    $("[data-pdp-colors]").innerHTML = p.colors.map((c) => `<button class="swatch !w-9 !h-9" style="background:${c.hex}" data-c="${c.id}" aria-pressed="false" aria-label="${esc(c.name)}"></button>`).join("");
    $("[data-pdp-sizes]").innerHTML = p.sizes.map((s) => `<button class="size !h-12 !min-w-[56px]" data-s="${esc(s)}" aria-pressed="${st.size === s}">${esc(s)}</button>`).join("");
    renderGallery(); setSide("front");

    $("[data-pdp-colors]").addEventListener("click", (e) => { const b = e.target.closest("[data-c]"); if (!b) return; st.color = b.dataset.c; renderGallery(); { const u = new URL(location.href); u.searchParams.set("color", st.color); history.replaceState(null, "", u); } });
    $("[data-pdp-sizes]").addEventListener("click", (e) => { const b = e.target.closest("[data-s]"); if (!b) return; st.size = b.dataset.s; $$("[data-s]").forEach((x) => x.setAttribute("aria-pressed", x === b)); renderGallery(); });
    $("[data-pdp-thumbs]").addEventListener("click", (e) => { const b = e.target.closest("[data-pdp-view]"); if (b) setSide(b.dataset.pdpView); });
    $("[data-pdp-flip]").addEventListener("click", (e) => { e.stopPropagation(); setSide(st.side === "front" ? "back" : "front"); });
    $$("[data-step]").forEach((b) => b.addEventListener("click", () => { st.qty = Math.max(1, Math.min(9, st.qty + +b.dataset.step)); $("[data-pdp-qty]").textContent = st.qty; }));
    $("[data-pdp-sizeguide-open]").addEventListener("click", () => { const d = $("[data-pdp-sizeguide]"); d.open = true; d.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" }); });

    // Zoom (click to toggle, pointer moves the focal point)
    stage.addEventListener("click", (e) => { if (e.target.closest("button")) return; stage.classList.toggle("is-zoom"); });
    stage.addEventListener("pointermove", (e) => { const r = stage.getBoundingClientRect(); stage.style.setProperty("--zx", `${((e.clientX - r.left) / r.width) * 100}%`); $$(".pdp-face", stage).forEach((f) => { f.style.setProperty("--zx", `${((e.clientX - r.left) / r.width) * 100}%`); f.style.setProperty("--zy", `${((e.clientY - r.top) / r.height) * 100}%`); }); });
    stage.addEventListener("pointerleave", () => stage.classList.remove("is-zoom"));

    function add() {
      if (!st.size) { SHOP.toast("Pick a size first", "i-close"); $("[data-s]")?.focus(); $("[data-pdp-sizes]").scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" }); return; }
      SHOP.addToBag(p.id, st.color, st.size, st.qty, true);
      SHOP.toast(`${p.name} · ${st.size}${st.qty > 1 ? ` ×${st.qty}` : ""} added to preview bag`); SHOP.bump("[data-bag-count]");
    }
    $("[data-pdp-add]").addEventListener("click", add);
    $("[data-pdp-bar-add]").addEventListener("click", add);
    const wishBtn = $("[data-pdp-wish]");
    wishBtn.setAttribute("aria-pressed", SHOP.isWished(p.id)); wishBtn.setAttribute("aria-label", `Save ${p.name}`);
    wishBtn.addEventListener("click", () => { SHOP.toggleWish(p.id); wishBtn.setAttribute("aria-pressed", SHOP.isWished(p.id)); });

    // Sticky mobile buy bar appears once the main button scrolls away
    const bar = $("[data-pdp-bar]"); bar.hidden = false; bar.classList.add("is-hidden");
    const addBtn = $("[data-pdp-add]"); let ticking = false;
    const syncBar = () => { ticking = false; bar.classList.toggle("is-hidden", addBtn.getBoundingClientRect().bottom > 0); };
    addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(syncBar); } }, { passive: true });
    syncBar();

    // Related: same artwork first, then pieces it shares an office fit with, then other types
    const rel = [];
    const push = (x) => { if (x && x.id !== p.id && !rel.includes(x)) rel.push(x); };
    PRODUCTS.filter((x) => x.art === p.art).forEach(push);
    OFFICES.filter((o) => o.outfit.includes(p.id)).forEach((o) => o.outfit.forEach((i) => push(byId(i))));
    PRODUCTS.filter((x) => x.type !== p.type && x.featured).forEach(push);
    SHOP.renderProducts($("[data-pdp-related]"), rel.slice(0, 4));
    return;
  }

  /* ======================================================================
     CEO TOOLS — Outfit builder
     ====================================================================== */
  const slotsHost = $("[data-fit-slots]");
  if (!slotsHost) return;
  const SLOTS = [
    { id: "head", label: "Head", opts: [null, ...PRODUCTS.filter((p) => p.type === "cap")] },
    { id: "top", label: "Top", opts: PRODUCTS.filter((p) => p.type === "tee") },
    { id: "layer", label: "Layer", opts: [null, ...PRODUCTS.filter((p) => p.type === "hoodie" || p.type === "robe")] },
  ];
  const fit = { head: { i: 1, c: 0 }, top: { i: SLOTS[1].opts.findIndex((p) => p.id === "ceo-mode-tee"), c: 0 }, layer: { i: 1, c: 0 } };
  if (fit.top.i < 0) fit.top.i = 0;
  const pick = (sid) => { const s = SLOTS.find((x) => x.id === sid); const p = s.opts[fit[sid].i]; return p ? { p, c: p.colors[fit[sid].c % p.colors.length] } : null; };
  const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem("bc." + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem("bc." + k, JSON.stringify(v)); } catch { /* ignore */ } } };
  let saved = store.get("fits", []);

  function renderSlots() {
    slotsHost.innerHTML = SLOTS.map((s) => {
      const x = pick(s.id);
      return `<div class="fit-slot" data-slot="${s.id}">
        ${x ? `<a class="thumb prod-thumb" href="${esc(BC_URL.productIn(x.p.id, x.c.id))}" tabindex="-1" aria-hidden="true">${visual(x.p, x.c, "front")}</a>` : `<div class="thumb"><div class="h-full grid place-items-center mono text-muted">None</div></div>`}
        <div class="min-w-0">
          <p class="mono text-muted">${s.label}</p>
          <p class="grotesk font-semibold leading-tight truncate">${x ? `<a class="prod-name" href="${esc(BC_URL.productIn(x.p.id, x.c.id))}">${esc(x.p.name)}</a>` : "Nothing — keep it simple"}</p>
          ${x ? `<div class="flex items-center gap-2.5 mt-2" role="group" aria-label="${s.label} colour">${x.p.colors.map((c, ci) => `<button class="swatch !w-6 !h-6" style="background:${c.hex}" data-fit-color="${ci}" aria-pressed="${c.id === x.c.id}" aria-label="${esc(c.name)}"></button>`).join("")}<span class="text-sm text-muted ml-1">${money(x.p.price)}</span></div>` : ""}
        </div>
        <div class="arrows"><button data-fit-step="-1" aria-label="Previous ${s.label.toLowerCase()}">‹</button><button data-fit-step="1" aria-label="Next ${s.label.toLowerCase()}">›</button></div>
      </div>`;
    }).join("");
  }
  const POS = {
    layer: "left:3%;top:20%;width:60%;height:72%;--r:-5deg;transform:rotate(-5deg)",
    top: (hasLayer) => (hasLayer ? "right:4%;top:28%;width:48%;height:58%;--r:5deg;transform:rotate(5deg)" : "left:20%;top:22%;width:60%;height:70%;--r:0deg"),
    head: (hasLayer) => (hasLayer ? "right:8%;top:5%;width:28%;height:24%;--r:9deg;transform:rotate(9deg)" : "left:34%;top:3%;width:32%;height:24%;--r:-4deg;transform:rotate(-4deg)"),
  };
  // Photo renders sit on their own studio backdrop, so they can't be layered as cut-outs:
  // they're dealt as overlapping 4:5 cards instead. Pieces without a render keep the drawn cut-out.
  const PHOTO_POS = {
    layer: "left:3%;top:21%;width:50%;height:62.5%;--r:-6deg;transform:rotate(-6deg)",
    top: (hasLayer) => (hasLayer ? "right:3%;top:30%;width:50%;height:62.5%;--r:5deg;transform:rotate(5deg)" : "left:17%;top:20%;width:56%;height:70%;--r:-2deg;transform:rotate(-2deg)"),
    head: (hasLayer) => (hasLayer ? "right:7%;top:3%;width:30%;height:37.5%;--r:7deg;transform:rotate(7deg)" : "right:5%;top:4%;width:32%;height:40%;--r:8deg;transform:rotate(8deg)"),
  };
  function renderStage(changed) {
    const stage = $("[data-fit-stage]");
    const L = pick("layer"), T = pick("top"), Hd = pick("head");
    const pos = (sid, x, hasLayer) => {
      const set = photoOf(x.p, x.c, "front") ? PHOTO_POS : POS;
      return typeof set[sid] === "function" ? set[sid](hasLayer) : set[sid];
    };
    const piece = (sid, x) => {
      if (!x) return "";
      const photo = !!photoOf(x.p, x.c, "front");
      return `<a href="${esc(BC_URL.productIn(x.p.id, x.c.id))}" class="fit-piece ${photo ? "is-photo" : ""} ${changed === sid || changed === "all" ? "is-in" : ""}" data-piece="${sid}" style="${pos(sid, x, !!L)}" aria-label="View ${esc(x.p.name)} in ${esc(x.c.name)}">${visual(x.p, x.c, "front", { eager: true })}</a>`;
    };
    stage.innerHTML = `${piece("layer", L)}${piece("top", T)}${piece("head", Hd)}
      <span class="fit-note mono">Draft renders · not in stock</span>`;
    stage.setAttribute("aria-label", `Fit: ${[Hd, T, L].filter(Boolean).map((x) => `${x.p.name} in ${x.c.name}`).join(", ")}`);
    const items = [Hd, T, L].filter(Boolean);
    $("[data-fit-total]").textContent = money(items.reduce((s, x) => s + x.p.price, 0));
    $("[data-fit-add]").textContent = `Add full fit · ${items.length} piece${items.length === 1 ? "" : "s"}`;
  }
  const render = (changed = "all") => { renderSlots(); renderStage(changed); };
  const agentSay = (id, text) => window.BC_AGENT_SAY && window.BC_AGENT_SAY(id, text);
  const fitTotal = () => $("[data-fit-total]").textContent;

  slotsHost.addEventListener("click", (e) => {
    const row = e.target.closest("[data-slot]"); if (!row) return; const sid = row.dataset.slot; const s = SLOTS.find((x) => x.id === sid);
    const st = e.target.closest("[data-fit-step]");
    if (st) { fit[sid] = { i: (fit[sid].i + +st.dataset.fitStep + s.opts.length) % s.opts.length, c: 0 }; render(sid); const np = pick(sid); agentSay("stylist", np ? `Swapped the ${s.label.toLowerCase()} to ${np.p.name} · fit ${fitTotal()}` : `Left the ${s.label.toLowerCase()} empty · fit ${fitTotal()}`); $(`[data-slot="${sid}"] [data-fit-step="${st.dataset.fitStep}"]`)?.focus(); return; }
    const sw = e.target.closest("[data-fit-color]");
    if (sw) { fit[sid].c = +sw.dataset.fitColor; render(sid); const cp = pick(sid); if (cp) agentSay("stylist", `Recoloured the ${cp.p.name} to ${cp.c.name}`); $(`[data-slot="${sid}"] [data-fit-color="${sw.dataset.fitColor}"]`)?.focus(); }
  });
  $("[data-fit-shuffle]").addEventListener("click", () => {
    SLOTS.forEach((s) => { const i = Math.floor(Math.random() * s.opts.length); const p = s.opts[i]; fit[s.id] = { i, c: p ? Math.floor(Math.random() * p.colors.length) : 0 }; });
    if (!pick("top")) fit.top.i = 0;
    render("all");
    agentSay("stylist", `Shuffled a new fit · ${["head", "top", "layer"].map(pick).filter(Boolean).length} pieces · ${fitTotal()}`);
  });
  let officeIx = 0;
  $("[data-fit-office]").addEventListener("click", () => {
    const o = OFFICES[officeIx++ % OFFICES.length];
    const set = { head: 0, layer: 0 }; let topSet = false;
    o.outfit.map(byId).forEach((p) => {
      if (p.type === "cap") set.head = SLOTS[0].opts.indexOf(p);
      else if (p.type === "tee") { fit.top = { i: SLOTS[1].opts.indexOf(p), c: 0 }; topSet = true; }
      else set.layer = SLOTS[2].opts.indexOf(p);
    });
    fit.head = { i: set.head, c: 0 }; fit.layer = { i: set.layer, c: 0 };
    if (!topSet) fit.top = { i: fit.top.i, c: 0 };
    render("all");
    $("[data-fit-office]").textContent = `Office: ${o.label} ↻`;
    agentSay("stylist", `Matched a fit to the ${o.label.toLowerCase()} office · ${fitTotal()}`);
    SHOP.toast(`${o.label} office fit — “${o.slogan}”`, "i-pin");
  });
  const sizeFor = (p) => {
    const s = $("[data-fit-size]").value;
    if (p.type === "cap") return "One size";
    if (p.type === "robe") return ["L", "XL", "2XL"].includes(s) ? "L/XL" : "S/M";
    return p.sizes.includes(s) ? s : defaultSize(p);
  };
  $("[data-fit-add]").addEventListener("click", () => {
    const items = ["head", "top", "layer"].map(pick).filter(Boolean);
    items.forEach((x) => SHOP.addToBag(x.p.id, x.c.id, sizeFor(x.p), 1, true));
    SHOP.toast(`Full fit added · ${items.length} pieces · ${$("[data-fit-total]").textContent}`); SHOP.bump("[data-bag-count]");
    agentSay("stylist", `Handed ${items.length} pieces to your bag · ${fitTotal()}`);
  });

  function renderSaved() {
    $("[data-fit-saved-count]").textContent = `(${saved.length})`;
    $("[data-fit-saved]").innerHTML = saved.length ? saved.map((f, k) => {
      const names = ["head", "top", "layer"].map((sid) => { const s = SLOTS.find((x) => x.id === sid); const p = s.opts[f[sid].i]; return p ? `${p.name} (${p.colors[f[sid].c % p.colors.length].name})` : null; }).filter(Boolean);
      return `<li class="flex items-center gap-3 p-3 rounded-2xl border hairline"><span class="grid place-items-center w-9 h-9 rounded-xl bg-pop text-canvas font-bold shrink-0">${k + 1}</span><p class="text-sm flex-1 min-w-0">${esc(names.join(" + "))}</p><button class="btn btn-ghost btn-sm" data-fit-load="${k}">Wear</button><button class="icon-btn !w-10 !h-10" data-fit-del="${k}" aria-label="Delete saved fit ${k + 1}"><svg width="16" height="16"><use href="#i-close"/></svg></button></li>`;
    }).join("") : `<li class="text-sm text-muted">No saved fits yet. Saved fits stay on this device.</li>`;
  }
  $("[data-fit-save]").addEventListener("click", () => {
    saved = [JSON.parse(JSON.stringify(fit)), ...saved].slice(0, 6); store.set("fits", saved); renderSaved();
    SHOP.toast("Fit saved on this device", "i-heart");
  });
  $("[data-fit-saved]").addEventListener("click", (e) => {
    const l = e.target.closest("[data-fit-load]"), d = e.target.closest("[data-fit-del]");
    if (l) { Object.assign(fit, JSON.parse(JSON.stringify(saved[+l.dataset.fitLoad]))); render("all"); $("[data-fit-stage]").scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" }); }
    if (d) { saved.splice(+d.dataset.fitDel, 1); store.set("fits", saved); renderSaved(); }
  });
  window.BC_FIT = { fit, pick };
  render("all"); renderSaved();
})();
