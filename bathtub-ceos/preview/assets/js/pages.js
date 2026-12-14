/* ==========================================================================
   BATHTUB CEOs — Phase Two pages: product detail (product.html?id=…) and
   CEO Tools (tools.html: Founder ID card + Outfit builder).
   Everything runs in the browser. Products stay drafts: no stock claims,
   prices are planned retail, and the bag is a local preview.
   ========================================================================== */
(() => {
  const page = document.body.dataset.page;
  if (page !== "product" && page !== "tools") return;
  const { PRODUCTS, OFFICES, byId } = window.BC_DATA;
  const { visual, mockupSVG, esc } = window.BC_MOCKUPS;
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
    $("[data-pdp-details]").innerHTML = `<ul>${DETAILS[p.type].map((d) => `<li>${esc(d)}</li>`).join("")}</ul><p class="mono text-muted mt-3">Targets for the supplier brief — not verified specs.</p>`;
    const T = SIZE_ROWS[p.type];
    $("[data-pdp-sizetable]").innerHTML = `<table class="size-table"><thead><tr>${T.cols.map((c) => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>${T.rows.map((r) => `<tr>${r.map((v, i) => (i ? `<td>${v}${typeof v === "number" ? " cm" : i === 1 && p.type !== "cap" ? " cm" : ""}</td>` : `<th scope="row" class="!text-fg !text-[13px]">${v}</th>`)).join("")}</tr>`).join("")}</tbody></table><p class="mono text-muted mt-3">Estimated garment measurements, ±2 cm. Final chart comes from the confirmed supplier blank.</p>`;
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
     CEO TOOLS — 01 Founder ID card
     ====================================================================== */
  const THEMES = [
    { id: "violet", name: "Violet", a: "#6C4DFF", b: "#A68CFF", fg: "#FFFFFF" },
    { id: "bubble", name: "Bubblegum", a: "#FF5FA8", b: "#FF9BC9", fg: "#1D1338" },
    { id: "sun", name: "Sunshine", a: "#FFD84D", b: "#FFB547", fg: "#1D1338" },
    { id: "aqua", name: "Aqua", a: "#4FD8E8", b: "#8BF0C9", fg: "#1D1338" },
    { id: "night", name: "Midnight", a: "#1D1338", b: "#4A3A80", fg: "#FFFFFF" },
  ];
  const form = $("[data-id-form]");
  if (form) {
    const card = $("[data-id-card]");
    const rnd = () => String(Math.floor(1 + Math.random() * 9998)).padStart(4, "0");
    const idst = { theme: "violet", no: rnd() };
    $("[data-id-offices]").innerHTML = OFFICES.map((o) => `<option value="${o.id}">${esc(o.label)}</option>`).join("");
    $("[data-id-themes]").innerHTML = THEMES.map((t) => `<button type="button" class="theme-dot" role="radio" aria-checked="${t.id === idst.theme}" aria-label="${t.name}" data-theme="${t.id}" style="background:linear-gradient(135deg,${t.a},${t.b})"></button>`).join("");
    const vals = () => {
      const f = new FormData(form);
      const o = OFFICES.find((x) => x.id === f.get("office")) || OFFICES[0];
      return { name: (f.get("name") || "").trim() || "Your Name", company: (f.get("company") || "").trim() || "Your Company", title: f.get("title"), office: o.label, agents: +f.get("agents"), theme: THEMES.find((t) => t.id === idst.theme) };
    };
    // Deterministic barcode from the card text (decorative)
    const bars = (seed) => { let h = 2166136261; for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } const out = []; for (let i = 0; i < 34; i++) { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; out.push(1 + (Math.abs(h) % 4)); } return out; };
    function renderCard() {
      const v = vals(); const t = v.theme;
      $("[data-id-agents-out]").textContent = v.agents;
      card.style.background = `radial-gradient(120% 90% at 100% 0%, ${t.b}, ${t.a} 60%)`; card.style.color = t.fg;
      card.innerHTML = `
        <div class="flex items-start justify-between gap-3 relative">
          <div class="flex items-center gap-2.5"><svg width="34" height="34" aria-hidden="true"><use href="#i-glyph"/></svg><span class="id-mono">Bathtub CEOs<br>Founder ID</span></div>
          <span class="id-mono text-right">No. ${idst.no}<br>Drop 001</span>
        </div>
        <div class="relative"><p class="id-name">${esc(v.name)}</p><p class="id-mono mt-2 opacity-90">${esc(v.title)} · ${esc(v.company)}</p></div>
        <div class="flex items-end justify-between gap-3 relative">
          <div class="grid gap-1.5"><span class="id-mono opacity-80">Office: ${esc(v.office)}</span><span class="id-mono opacity-80">AI agents: ${v.agents} · Humans: 1</span><span class="id-mono">CEO mode ✓</span></div>
          <div class="grid justify-items-end gap-2"><span class="id-chip" aria-hidden="true"></span><span class="id-bars" aria-hidden="true">${bars(v.name + v.company + idst.no).map((w) => `<i style="width:${w}px"></i>`).join("")}</span></div>
        </div>`;
      $$("[data-theme]").forEach((b) => b.setAttribute("aria-checked", b.dataset.theme === idst.theme));
    }
    form.addEventListener("input", renderCard);
    form.addEventListener("submit", (e) => e.preventDefault());
    $("[data-id-themes]").addEventListener("click", (e) => { const b = e.target.closest("[data-theme]"); if (b) { idst.theme = b.dataset.theme; renderCard(); } });
    $("[data-id-themes]").addEventListener("keydown", (e) => {
      if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return; e.preventDefault();
      const i = THEMES.findIndex((t) => t.id === idst.theme); const n = (i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1) + THEMES.length) % THEMES.length;
      idst.theme = THEMES[n].id; renderCard(); $(`[data-theme="${idst.theme}"]`).focus();
    });
    $("[data-id-reroll]").addEventListener("click", () => { idst.no = rnd(); renderCard(); });

    // Tilt + shine
    const tilt = $("[data-id-tilt]");
    if (!reduced) {
      tilt.addEventListener("pointermove", (e) => { const r = tilt.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; card.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 14}deg)`; card.style.setProperty("--shine", `${(x + 0.5) * 100}%`); });
      tilt.addEventListener("pointerleave", () => { card.style.transform = ""; });
    }

    // Canvas export (1200×750). Draws the same layout as the HTML card.
    async function drawPNG() {
      const v = vals(); const t = v.theme;
      const cv = $("[data-id-canvas]"); const W = cv.width, H = cv.height; const g = cv.getContext("2d");
      try { await Promise.all([document.fonts.load('800 120px "Bricolage Grotesque"'), document.fonts.load('400 24px "JetBrains Mono"')]); } catch { /* fall back to system fonts */ }
      g.clearRect(0, 0, W, H);
      g.save(); g.beginPath(); g.roundRect(0, 0, W, H, 64); g.clip();
      const grd = g.createRadialGradient(W, 0, 40, W, 0, W * 1.15); grd.addColorStop(0, t.b); grd.addColorStop(0.6, t.a); grd.addColorStop(1, t.a);
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      const sh = g.createLinearGradient(0, 0, W, H); sh.addColorStop(0.3, "rgba(255,255,255,0)"); sh.addColorStop(0.45, "rgba(255,255,255,.16)"); sh.addColorStop(0.6, "rgba(255,255,255,0)");
      g.fillStyle = sh; g.fillRect(0, 0, W, H);
      g.fillStyle = t.fg;
      // Glyph from the inline sprite (viewBox 0 0 64 64)
      g.save(); g.translate(78, 70); g.scale(84 / 64, 84 / 64);
      $$("#i-glyph path").forEach((pth) => g.fill(new Path2D(pth.getAttribute("d")), pth.getAttribute("fill-rule") || "nonzero"));
      g.restore();
      const mono = (s, x, y, align = "left", a = 1) => { g.globalAlpha = a; g.font = '400 24px "JetBrains Mono", ui-monospace, monospace'; g.textAlign = align; g.fillText(s.toUpperCase(), x, y); g.globalAlpha = 1; };
      mono("Bathtub CEOs", 182, 104); mono("Founder ID", 182, 138);
      mono(`No. ${idst.no}`, W - 78, 104, "right"); mono("Drop 001", W - 78, 138, "right");
      // Name: shrink to fit, wrap to two lines if needed
      let size = 150; const maxW = W - 156;
      g.textAlign = "left";
      const words = v.name.split(/\s+/);
      let lines;
      for (; size > 60; size -= 4) {
        g.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
        if (g.measureText(v.name).width <= maxW) { lines = [v.name]; break; }
        if (words.length > 1 && size <= 120) { const mid = Math.ceil(words.length / 2); const l = [words.slice(0, mid).join(" "), words.slice(mid).join(" ")]; if (l.every((s) => g.measureText(s).width <= maxW)) { lines = l; break; } }
      }
      lines = lines || [v.name];
      const lh = size * 0.92; const top = H / 2 - ((lines.length - 1) * lh) / 2 + size * 0.28;
      lines.forEach((l, i) => g.fillText(l, 78, top + i * lh));
      mono(`${v.title} · ${v.company}`, 78, top + (lines.length - 1) * lh + 62, "left", 0.9);
      mono(`Office: ${v.office}`, 78, H - 150, "left", 0.8);
      mono(`AI agents: ${v.agents} · Humans: 1`, 78, H - 112, "left", 0.8);
      mono("CEO mode ✓", 78, H - 74);
      // Chip + barcode
      const cg = g.createLinearGradient(W - 198, H - 250, W - 78, H - 160); cg.addColorStop(0, "#FFE58A"); cg.addColorStop(1, "#FFC93C");
      g.fillStyle = cg; g.beginPath(); g.roundRect(W - 198, H - 250, 120, 90, 18); g.fill();
      g.fillStyle = t.fg; g.globalAlpha = 0.85;
      const b = bars(v.name + v.company + idst.no); let x = W - 78 - b.reduce((s, w) => s + w * 2.5 + 5, 0) + 5;
      b.forEach((w) => { g.fillRect(x, H - 130, w * 2.5, 56); x += w * 2.5 + 5; });
      g.restore();
      return cv;
    }
    $("[data-id-download]").addEventListener("click", async () => {
      const cv = await drawPNG();
      cv.toBlob((blob) => {
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
        a.download = `bathtub-ceos-founder-id-${idst.no}.png`; document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
        SHOP.toast("Founder ID saved as PNG — made in your browser");
      }, "image/png");
    });
    window.BC_IDCARD = { drawPNG };
    renderCard();
  }

  /* ======================================================================
     CEO TOOLS — 02 Outfit builder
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
        <div class="thumb">${x ? visual(x.p, x.c, "front") : `<div class="h-full grid place-items-center mono text-muted">None</div>`}</div>
        <div class="min-w-0">
          <p class="mono text-muted">${s.label}</p>
          <p class="grotesk font-semibold leading-tight truncate">${x ? esc(x.p.name) : "Nothing — keep it simple"}</p>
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
  function renderStage(changed) {
    const stage = $("[data-fit-stage]");
    const L = pick("layer"), T = pick("top"), Hd = pick("head");
    const piece = (sid, x, style) => (x ? `<div class="fit-piece ${changed === sid || changed === "all" ? "is-in" : ""}" data-piece="${sid}" style="${style}">${mockupSVG(x.p, x.c, "front")}</div>` : "");
    stage.innerHTML = `${piece("layer", L, POS.layer)}${piece("top", T, POS.top(!!L))}${piece("head", Hd, POS.head(!!L))}
      <span class="absolute left-4 bottom-4 mono text-muted">Draft mockups · not in stock</span>`;
    stage.setAttribute("aria-label", `Fit: ${[Hd, T, L].filter(Boolean).map((x) => `${x.p.name} in ${x.c.name}`).join(", ")}`);
    const items = [Hd, T, L].filter(Boolean);
    $("[data-fit-total]").textContent = money(items.reduce((s, x) => s + x.p.price, 0));
    $("[data-fit-add]").textContent = `Add full fit · ${items.length} piece${items.length === 1 ? "" : "s"}`;
  }
  const render = (changed = "all") => { renderSlots(); renderStage(changed); };

  slotsHost.addEventListener("click", (e) => {
    const row = e.target.closest("[data-slot]"); if (!row) return; const sid = row.dataset.slot; const s = SLOTS.find((x) => x.id === sid);
    const st = e.target.closest("[data-fit-step]");
    if (st) { fit[sid] = { i: (fit[sid].i + +st.dataset.fitStep + s.opts.length) % s.opts.length, c: 0 }; render(sid); $(`[data-slot="${sid}"] [data-fit-step="${st.dataset.fitStep}"]`)?.focus(); return; }
    const sw = e.target.closest("[data-fit-color]");
    if (sw) { fit[sid].c = +sw.dataset.fitColor; render(sid); $(`[data-slot="${sid}"] [data-fit-color="${sw.dataset.fitColor}"]`)?.focus(); }
  });
  $("[data-fit-shuffle]").addEventListener("click", () => {
    SLOTS.forEach((s) => { const i = Math.floor(Math.random() * s.opts.length); const p = s.opts[i]; fit[s.id] = { i, c: p ? Math.floor(Math.random() * p.colors.length) : 0 }; });
    if (!pick("top")) fit.top.i = 0;
    render("all");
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
