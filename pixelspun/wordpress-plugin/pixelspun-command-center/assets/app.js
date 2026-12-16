/* PixelSpun Music Video Command Center — dashboard (vanilla JS, no build step).
 * Every number shown comes from the worker API; live updates come from Server-Sent Events.
 */
(function () {
  "use strict";
  const CFG = window.PIXELSPUN || {};
  const root = document.getElementById("pixelspun-app");
  if (!root) return;

  /* ---------------------------------------------------------------- utils */
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (sel, el) => (el || root).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || root).querySelectorAll(sel));
  const fmtT = (s) => (s == null ? "–" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);
  const usd = (n) => "$" + Number(n || 0).toFixed(2);
  const pill = (st, label) => `<span class="ps-pill st-${esc(st)}">${esc(label || String(st || "").replace(/_/g, " "))}</span>`;
  const label = (s) => String(s || "").replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

  async function api(path, opts = {}) {
    const o = { method: opts.method || "GET", headers: { "X-WP-Nonce": CFG.nonce }, credentials: "same-origin" };
    if (opts.body instanceof FormData) o.body = opts.body;
    else if (opts.body !== undefined) { o.body = JSON.stringify(opts.body); o.headers["Content-Type"] = "application/json"; }
    const sep = path.includes("?") ? "&" : "?";
    const r = await fetch(CFG.rest + "api/" + path + (o.method === "GET" ? sep + "_=" + Date.now() : ""), o);
    let data = null;
    try { data = await r.json(); } catch (e) { /* empty */ }
    if (!r.ok) throw new Error((data && (data.detail || data.message)) || `HTTP ${r.status}`);
    return data;
  }

  function upload(path, fd, onProgress) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open("POST", CFG.rest + "api/" + path);
      x.setRequestHeader("X-WP-Nonce", CFG.nonce);
      x.upload.onprogress = (e) => e.lengthComputable && onProgress && onProgress(e.loaded / e.total);
      x.onload = () => {
        let d = null;
        try { d = JSON.parse(x.responseText); } catch (e) { /* */ }
        x.status < 300 ? resolve(d) : reject(new Error((d && (d.detail || d.message)) || `HTTP ${x.status}`));
      };
      x.onerror = () => reject(new Error("Network error"));
      x.send(fd);
    });
  }

  let toastT;
  function toast(msg) {
    let t = document.querySelector(".ps-toast");
    if (!t) { t = document.createElement("div"); t.className = "ps-toast"; document.body.appendChild(t); }
    t.textContent = msg; t.style.display = "block";
    clearTimeout(toastT); toastT = setTimeout(() => (t.style.display = "none"), 3800);
  }
  async function act(fn, ok) {
    try { const r = await fn(); if (ok) toast(ok); return r; } catch (e) { toast("⚠ " + e.message); throw e; }
  }

  /* ---------------------------------------------------------------- icons */
  const I = {
    studio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    production: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-3v10l-6-3"/></svg>',
    library: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    distribution: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/></svg>',
    resources: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/></svg>',
  };
  const TABS = [["studio", "Studio"], ["production", "Production"], ["library", "Video Library"], ["distribution", "Distribution"], ["resources", "AI Resources"]];

  /* ---------------------------------------------------------------- state */
  const S = { tab: (location.hash.slice(1) || "studio"), meta: null, projects: [], sel: null, detail: null, sceneSel: null,
              aesthetics: ["anime_premium"], file: null, live: false, distProject: null, lib: [] };

  /* ---------------------------------------------------------------- shell */
  function shell() {
    root.innerHTML = `
    <div class="ps-shell">
      <aside class="ps-side">
        <div class="ps-brand"><span class="ps-logo"></span><div><b>PIXELSPUN</b><small>MUSIC VIDEO COMMAND CENTER</small></div></div>
        <nav class="ps-nav">${TABS.map(([k, l]) => `<button data-tab="${k}">${I[k]}<span>${l}</span></button>`).join("")}</nav>
        <div class="ps-side-foot"><div class="ps-estop-mini" id="ps-estop-mini"></div><span class="ps-live" id="ps-live"><i></i>Live</span> · ${esc(CFG.user || "")}</div>
      </aside>
      <main class="ps-main">
        <div class="ps-mobile-brand"><span class="ps-logo"></span><div><b>PIXELSPUN</b><small>MUSIC VIDEO COMMAND CENTER</small></div></div>
        <div id="ps-view"></div>
      </main>
      <nav class="ps-tabbar">${TABS.map(([k, l]) => `<button data-tab="${k}">${I[k]}<span>${l.replace("Video ", "").replace("AI ", "")}</span></button>`).join("")}</nav>
    </div>`;
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-tab]");
      if (b) go(b.dataset.tab);
    });
  }

  function go(tab) {
    S.tab = tab;
    history.replaceState(null, "", "#" + tab);
    $$("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
    window.scrollTo({ top: 0 });
    render();
  }

  async function render() {
    const v = $("#ps-view");
    try {
      if (S.tab === "studio") await renderStudio(v);
      else if (S.tab === "production") await renderProduction(v);
      else if (S.tab === "library") await renderLibrary(v);
      else if (S.tab === "distribution") await renderDistribution(v);
      else await renderResources(v);
    } catch (e) {
      v.innerHTML = `<div class="ps-card ps-empty"><b>Worker unreachable</b>${esc(e.message)}<p class="ps-note">Check Settings → PixelSpun (worker URL and API token).</p></div>`;
    }
  }

  /* ================================================================ STUDIO */
  async function renderStudio(v) {
    S.meta = S.meta || (await api("meta"));
    const drafts = (await api("projects")).filter((p) => p.status === "awaiting_audio");
    const presets = S.meta.presets;
    v.innerHTML = `
    <div class="ps-head"><div><h1>Studio</h1><p>Upload a finished Suno song, pick the look, generate.</p></div></div>
    ${drafts.length ? `<div class="ps-card" style="margin-bottom:16px;border-color:var(--v)">
      <span class="ps-label">Waiting for your audio</span>
      ${drafts.map((d) => `<div class="ps-row" style="justify-content:space-between;padding:6px 0"><div><b>${esc(d.title)}</b><div class="ps-note">${esc(d.aesthetic)}</div></div>
        <label class="ps-row"><input type="radio" name="ps-attach" value="${d.id}"> Attach upload to this project</label></div>`).join("")}
      <label class="ps-row ps-note"><input type="radio" name="ps-attach" value="" checked> Create a new project instead</label>
    </div>` : ""}
    <div class="ps-grid g2">
      <div class="ps-card">
        <div class="ps-drop" id="ps-drop">
          <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" stroke-width="1.6"><path d="M12 16V4m0 0-4 4m4-4 4 4"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>
          <b id="ps-drop-t">Drop your Suno song</b><span>MP3 or WAV · or tap to browse</span>
          <input type="file" id="ps-file" accept=".mp3,.wav,.m4a,.flac,audio/*" hidden>
        </div>
        <div class="ps-wave ps-hide" id="ps-wave"><canvas id="ps-wave-c"></canvas></div>
        <audio id="ps-audio" class="ps-hide" controls style="width:100%;margin-top:10px"></audio>
        <div class="ps-field" style="margin-top:16px"><span class="ps-label">…or authorized Suno download URL</span>
          <input class="ps-input" id="ps-url" placeholder="https://cdn1.suno.ai/….mp3"></div>
        <div class="ps-grid g2" style="gap:12px">
          <div class="ps-field"><span class="ps-label">Song title</span><input class="ps-input" id="ps-title" placeholder="REG A Freestyle"></div>
          <div class="ps-field"><span class="ps-label">Artist</span><input class="ps-input" id="ps-artist" placeholder="Artist name"></div>
        </div>
        <div class="ps-field"><span class="ps-label">Lyrics (optional — Whisper transcribes if empty)</span><textarea class="ps-textarea" id="ps-lyrics" placeholder="Paste your lyrics…"></textarea></div>
        <div class="ps-field"><span class="ps-label">Creative direction</span><textarea class="ps-textarea" id="ps-brief" placeholder="Story, world, characters…"></textarea></div>
      </div>
      <div class="ps-card">
        <span class="ps-label">Visual aesthetic (mix up to 3)</span>
        <div class="ps-chips" id="ps-aes">${Object.entries(presets).map(([k, l]) => `<button class="ps-chip ${S.aesthetics.includes(k) ? "on" : ""}" data-aes="${k}">${esc(l)}</button>`).join("")}</div>
        <div class="ps-grid g2" style="gap:12px;margin-top:18px">
          <div class="ps-field"><span class="ps-label">Primary aspect</span><select class="ps-select" id="ps-aspect"><option>16:9</option><option>9:16</option><option>1:1</option></select></div>
          <div class="ps-field"><span class="ps-label">Resolution</span><select class="ps-select" id="ps-res"><option value="1080p">1080p</option><option value="720p">720p (faster)</option></select></div>
        </div>
        <div class="ps-field"><span class="ps-label">Character reference photo (optional)</span><input type="file" id="ps-ref" accept="image/*" class="ps-input">
          <label class="ps-row ps-note" style="margin-top:8px"><input type="checkbox" id="ps-ref-ok" class="ps-check"> I have the right to use this person's likeness</label></div>
        <div class="ps-toggle-row"><div>Lyric captions<small>Animated typography on screen</small></div><label class="ps-switch"><input type="checkbox" id="ps-captions" checked><span></span></label></div>
        <div class="ps-toggle-row"><div>Lip synchronization<small>Needs a GPU worker — reported if unavailable</small></div><label class="ps-switch"><input type="checkbox" id="ps-lip"><span></span></label></div>
        <div class="ps-field" style="margin-top:14px"><span class="ps-label">Commercial use of this song</span>
          <select class="ps-select" id="ps-comm"><option value="unknown">Not sure</option><option value="commercial">Commercial (Suno paid plan)</option><option value="non_commercial">Non-commercial</option></select></div>
        <div class="ps-field"><span class="ps-label">Maximum expenditure (USD)</span><input class="ps-input" id="ps-spend" type="number" min="0" step="0.01" value="0">
          <p class="ps-note">Default $0. Paid generation is refused by the zero-cost gate unless you raise this.</p></div>
        <div id="ps-up" class="ps-hide" style="margin-bottom:12px"><div class="ps-bar"><i id="ps-up-bar"></i></div><p class="ps-note" id="ps-up-t"></p></div>
        <button class="ps-btn ps-btn-primary ps-btn-xl" id="ps-go">Generate Music Video</button>
        <div style="height:10px"></div>
        <button class="ps-btn ps-btn-xl" id="ps-album-btn">Generate Entire Album</button>
        <div id="ps-album" class="ps-hide" style="margin-top:14px">
          <div class="ps-field"><span class="ps-label">Album title</span><input class="ps-input" id="ps-album-title"></div>
          <div class="ps-field"><span class="ps-label">Songs (5–30)</span><input class="ps-input" type="file" id="ps-album-files" multiple accept=".mp3,.wav,audio/*"></div>
          <button class="ps-btn ps-btn-primary ps-btn-xl" id="ps-album-go">Start Album Factory</button>
        </div>
      </div>
    </div>`;

    const drop = $("#ps-drop"), fileIn = $("#ps-file");
    drop.onclick = () => fileIn.click();
    ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("hover"); }));
    ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("hover"); }));
    drop.addEventListener("drop", (e) => e.dataTransfer.files[0] && pickFile(e.dataTransfer.files[0]));
    fileIn.onchange = () => fileIn.files[0] && pickFile(fileIn.files[0]);
    $("#ps-aes").onclick = (e) => {
      const c = e.target.closest("[data-aes]"); if (!c) return;
      const k = c.dataset.aes, i = S.aesthetics.indexOf(k);
      if (i >= 0) { if (S.aesthetics.length > 1) S.aesthetics.splice(i, 1); }
      else { if (S.aesthetics.length >= 3) S.aesthetics.shift(); S.aesthetics.push(k); }
      $$("[data-aes]").forEach((x) => x.classList.toggle("on", S.aesthetics.includes(x.dataset.aes)));
    };
    $("#ps-go").onclick = submitSong;
    $("#ps-album-btn").onclick = () => $("#ps-album").classList.toggle("ps-hide");
    $("#ps-album-go").onclick = submitAlbum;
    if (S.file) pickFile(S.file);
  }

  async function pickFile(f) {
    S.file = f;
    $("#ps-drop-t").textContent = f.name;
    if (!$("#ps-title").value) $("#ps-title").value = f.name.replace(/\.[^.]+$/, "");
    const audio = $("#ps-audio");
    audio.src = URL.createObjectURL(f);
    audio.classList.remove("ps-hide");
    const wrap = $("#ps-wave"); wrap.classList.remove("ps-hide");
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const buf = await ctx.decodeAudioData(await f.arrayBuffer());
      const data = buf.getChannelData(0), c = $("#ps-wave-c"), dpr = window.devicePixelRatio || 1;
      c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr;
      const g = c.getContext("2d"), n = Math.floor(c.width / (3 * dpr)), step = Math.floor(data.length / n);
      const peaks = [];
      for (let i = 0; i < n; i++) { let m = 0; for (let j = i * step; j < (i + 1) * step; j += 16) m = Math.max(m, Math.abs(data[j])); peaks.push(m); }
      const draw = (pos) => {
        g.clearRect(0, 0, c.width, c.height);
        peaks.forEach((p, i) => {
          const h = Math.max(2 * dpr, p * c.height * 0.9), x = i * 3 * dpr;
          g.fillStyle = i / n < pos ? "#a78bfa" : "#3b3450";
          g.fillRect(x, (c.height - h) / 2, 2 * dpr, h);
        });
      };
      draw(0);
      audio.ontimeupdate = () => draw(audio.currentTime / buf.duration);
      wrap.onclick = (e) => { const r = wrap.getBoundingClientRect(); audio.currentTime = ((e.clientX - r.left) / r.width) * buf.duration; audio.play(); };
      ctx.close();
    } catch (e) { /* preview only */ }
  }

  async function submitSong() {
    const url = $("#ps-url").value.trim();
    if (!S.file && !url) return toast("Add an audio file or a Suno URL");
    const fd = new FormData();
    if (S.file) fd.append("file", S.file);
    const attach = (document.querySelector('input[name="ps-attach"]:checked') || {}).value;
    const ref = $("#ps-ref").files[0];
    Object.entries({ suno_url: url, title: $("#ps-title").value, artist: $("#ps-artist").value, lyrics: $("#ps-lyrics").value,
      brief: $("#ps-brief").value, aesthetic: S.aesthetics.join("+"), aspect: $("#ps-aspect").value, resolution: $("#ps-res").value,
      captions: $("#ps-captions").checked, lip_sync: $("#ps-lip").checked, max_spend: $("#ps-spend").value || "0",
      commercial_use: $("#ps-comm").value, generate: true, character_ref_authorized: $("#ps-ref-ok").checked }).forEach(([k, v]) => fd.append(k, v));
    if (attach) fd.append("project_id", attach);
    if (ref) fd.append("character_ref", ref);
    const btn = $("#ps-go"); btn.disabled = true;
    $("#ps-up").classList.remove("ps-hide");
    try {
      const r = await upload("songs", fd, (p) => { $("#ps-up-bar").style.width = p * 100 + "%"; $("#ps-up-t").textContent = `Uploading ${Math.round(p * 100)}%`; });
      toast(r.duplicate ? "This audio was already imported — opening its project" : "Imported. Production started.");
      S.file = null; S.sel = r.project_id; go("production");
    } catch (e) { toast("⚠ " + e.message); btn.disabled = false; }
  }

  async function submitAlbum() {
    const files = $("#ps-album-files").files;
    if (!files.length) return toast("Choose the album's songs");
    if (files.length < 5 && !confirm(`Album mode is designed for 5–30 songs. Continue with ${files.length}?`)) return;
    if (!$("#ps-artist").value) return toast("Enter the artist name");
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append("files[]", f));
    Object.entries({ artist: $("#ps-artist").value, album_title: $("#ps-album-title").value || "Untitled Album", aesthetic: S.aesthetics.join("+"),
      brief: $("#ps-brief").value, resolution: $("#ps-res").value, commercial_use: $("#ps-comm").value, generate: true }).forEach(([k, v]) => fd.append(k, v));
    $("#ps-up").classList.remove("ps-hide");
    try {
      const r = await upload("albums", fd, (p) => { $("#ps-up-bar").style.width = p * 100 + "%"; $("#ps-up-t").textContent = `Uploading album ${Math.round(p * 100)}%`; });
      toast(`Album factory started: ${r.tracks.filter((t) => t.project_id).length} tracks`);
      go("production");
    } catch (e) { toast("⚠ " + e.message); }
  }

  /* ============================================================ PRODUCTION */
  async function renderProduction(v) {
    S.meta = S.meta || (await api("meta"));
    S.projects = await api("projects");
    if (!S.sel && S.projects.length) S.sel = S.projects[0].id;
    v.innerHTML = `
    <div class="ps-head"><div><h1>Production</h1><p>Live pipeline status from the worker.</p></div><span class="ps-live ${S.live ? "on" : ""}" id="ps-live2"><i></i>${S.live ? "Live" : "Connecting…"}</span></div>
    ${S.projects.length ? "" : `<div class="ps-card ps-empty"><b>No projects yet</b>Upload a song in the Studio tab.</div>`}
    <div class="ps-grid" id="ps-plist">${S.projects.map(projCard).join("")}</div>
    <div id="ps-detail" style="margin-top:18px"></div>`;
    $("#ps-plist").onclick = (e) => { const c = e.target.closest("[data-pid]"); if (c) { S.sel = +c.dataset.pid; S.sceneSel = null; renderProduction(v); } };
    if (S.sel) await renderDetail();
  }

  function projCard(p) {
    return `<div class="ps-card ps-proj ${p.id === S.sel ? "sel" : ""}" data-pid="${p.id}">
      <div class="ps-art" style="${p.artwork_url ? `background-image:url('${esc(p.artwork_url)}')` : ""}"></div>
      <div>
        <div class="ps-row" style="justify-content:space-between"><h3>${esc(p.title)}</h3>${pill(p.status)}</div>
        <div class="ps-note" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(p.concept || p.status_message || "")}</div>
        <div class="ps-meta"><span>Stage <b>${esc(label(p.stage))}</b></span><span>Scenes <b>${p.scenes_done}/${p.scenes_total || 0}</b> (${(p.scenes_total || 0) - p.scenes_done} left)</span>
          <span>Provider <b>${esc(p.active_provider || "–")}</b></span><span>Spend <b>${usd(p.spent_usd)}</b> / ${usd(p.max_spend_usd)}</span>
          <span>QC <b>${p.quality_score == null ? "–" : p.quality_score}</b></span>${p.errors ? `<span style="color:var(--bad)">Errors <b>${p.errors}</b></span>` : ""}</div>
        <div class="ps-row" style="gap:10px"><div class="ps-bar" style="flex:1"><i style="width:${p.progress}%"></i></div><b style="font-size:13px">${p.progress}%</b></div>
      </div></div>`;
  }

  async function renderDetail() {
    const d = (S.detail = await api("projects/" + S.sel));
    const el = $("#ps-detail"); if (!el) return;
    const stIdx = S.meta.stages.indexOf(d.stage);
    const agents = Object.fromEntries(d.agents.map((a) => [a.agent, a]));
    const sceneSel = d.scenes.find((s) => s.id === S.sceneSel);
    el.innerHTML = `
    <div class="ps-card">
      <div class="ps-row" style="justify-content:space-between;margin-bottom:14px"><div><span class="ps-label">Pipeline</span><b>${esc(d.title)}</b> <span class="ps-note">${esc(d.status_message || "")}</span></div>
        <div class="ps-row">
          ${d.status === "paused" ? `<button class="ps-btn ps-btn-sm" data-a="resume">Resume</button>` : `<button class="ps-btn ps-btn-sm" data-a="pause">Pause</button>`}
          <button class="ps-btn ps-btn-sm" data-a="retry">Retry failed</button>
          <button class="ps-btn ps-btn-sm" data-a="rerender" ${d.scenes.length ? "" : "disabled"}>Re-render</button>
          ${d.stage === "IMPORTED" || d.status === "failed" ? `<button class="ps-btn ps-btn-sm ps-btn-primary" data-a="generate">Generate</button>` : ""}
          <button class="ps-btn ps-btn-sm ps-btn-danger" data-a="cancel">Cancel</button>
        </div></div>
      <div class="ps-stages">${S.meta.stages.map((s, i) => `<div class="${i < stIdx ? "done" : i === stIdx ? "cur" : ""}">${esc(label(s))}</div>`).join("")}</div>
      ${d.lip_sync_status ? `<p class="ps-note">Lip sync: ${esc(d.lip_sync_status)}</p>` : ""}
    </div>
    <div class="ps-card" style="margin-top:14px"><span class="ps-label">Agents</span>
      <div class="ps-agents">${S.meta.agents.map((a, i) => { const j = agents[a.key] || { status: "idle" };
        return `<div class="ps-agent"><small>AGENT 0${i + 1}</small><b>${esc(a.label)}</b>${pill(j.status)}${j.message ? `<p>${esc(j.message)}</p>` : ""}</div>`; }).join("")}</div>
    </div>
    <div class="ps-card" style="margin-top:14px">
      <div class="ps-row" style="justify-content:space-between"><span class="ps-label">Scene timeline · ${d.scenes.length} scenes</span>
        <span class="ps-note">Drag to reorder visuals (cuts stay on the beat)</span></div>
      ${d.scenes.length ? `<div class="ps-timeline" id="ps-tl">${d.scenes.map(sceneTile).join("")}</div>` : `<p class="ps-note">Storyboard not built yet.</p>`}
      ${sceneSel ? sceneEditor(sceneSel) : ""}
    </div>
    <div class="ps-grid g2" style="margin-top:14px">
      <div class="ps-card"><span class="ps-label">Music intelligence</span>${d.analysis ? `
        <div class="ps-meta"><span>BPM <b>${d.analysis.bpm}</b></span><span>Key <b>${esc(d.analysis.key)}</b></span><span>Beats <b>${d.analysis.beats_count}</b></span>
          <span>Length <b>${fmtT(d.analysis.duration)}</b></span><span>Lyrics <b>${esc(d.analysis.lyrics_source)}</b></span></div>
        <canvas id="ps-energy" style="width:100%;height:70px"></canvas>
        <div class="ps-chips" style="margin-top:8px">${d.analysis.sections.map((s) => `<span class="ps-chip" style="cursor:default">${esc(s.label)} ${fmtT(s.start)}–${fmtT(s.end)} · ${esc(s.emotion)}</span>`).join("")}</div>
        <p class="ps-note">${esc(d.analysis.sections_note)}</p>` : `<p class="ps-note">Not analyzed yet.</p>`}</div>
      <div class="ps-card"><span class="ps-label">Quality assessment</span>${d.quality ? `
        <div class="ps-score">${d.quality.score}<small> / 100 · target ${d.quality.target}</small></div>
        <ul class="ps-qc">${d.quality.checks.map((c) => `<li><div>${esc(label(c.check))}${c.kind !== "measured" ? ` <i class="ps-note">(${esc(c.kind)})</i>` : ""}<span>${esc(c.measured)}</span></div><b>${c.score}/${c.weight}</b></li>`).join("")}</ul>
        <p class="ps-note"><b>Needs your review (not scored):</b> ${d.quality.requires_human_review.map(esc).join("; ")}</p>` : `<p class="ps-note">Runs after editing.</p>`}</div>
    </div>
    ${d.treatment ? `<div class="ps-card" style="margin-top:14px"><span class="ps-label">Creative treatment</span><p>${esc(d.treatment.concept)}</p>
      <div class="ps-chips">${d.treatment.acts.map((a) => `<span class="ps-chip" style="cursor:default">${esc(a.name)} · ${fmtT(a.start)}</span>`).join("")}</div>
      <div class="ps-grid g3" style="margin-top:14px">${d.characters.map((c) => `<div><div class="ps-art wide" style="${c.sheet_url ? `background-image:url('${esc(c.sheet_url)}')` : ""}">${c.sheet_url ? "" : `<span class="ps-note" style="display:grid;place-items:center;height:100%">No sheet yet — not cast in any scene</span>`}</div><b style="display:block;margin-top:8px">${esc(c.name)}</b><span class="ps-note">${esc(c.role)} · seed ${c.seed}</span></div>`).join("")}</div></div>` : ""}
    ${d.errors_list.length ? `<div class="ps-card" style="margin-top:14px"><span class="ps-label">Production errors</span>${d.errors_list.map((e) => `<div class="ps-err"><b>${esc(e.source)}</b> · ${esc(e.created_at)}<br>${esc(e.message)}</div>`).join("")}</div>` : ""}`;

    el.onclick = onDetailClick;
    if (d.analysis) drawEnergy(d.analysis);
    const tl = $("#ps-tl");
    if (tl) bindDrag(tl);
  }

  function sceneTile(s) {
    return `<div class="ps-scene ${s.id === S.sceneSel ? "sel" : ""}" data-sid="${s.id}" draggable="true">
      <div class="ps-art" style="${s.thumb_url ? `background-image:url('${esc(s.thumb_url)}')` : ""}"></div>
      <span class="ps-badge">${pill(s.status)}</span>
      <div class="ps-sc-meta"><b>#${s.idx + 1}</b><span>${fmtT(s.start)}–${fmtT(s.end)}</span><span>${esc(s.section || "")}</span></div></div>`;
  }

  function sceneEditor(s) {
    const moves = ["slow_push_in", "push_in", "fast_push_in", "slow_pull_out", "pan_left", "pan_right", "drift_left", "tilt_up", "whip_pan", "shake_push", "zoom_punch", "parallax"];
    const trans = ["cut", "flash", "dip", "glitch", "zoom_punch"];
    return `<div class="ps-scene-edit">
      <div>${s.thumb_url ? `<img src="${esc(s.thumb_url)}" alt="">` : `<div class="ps-art wide"></div>`}
        <div class="ps-meta"><span>Scene <b>#${s.idx + 1}</b></span><span><b>${s.start.toFixed(2)}–${s.end.toFixed(2)}s</b></span><span>Act <b>${esc(s.act)}</b></span>
          <span>Character <b>${esc(s.character || "—")}</b></span><span>Location <b>${esc(s.location)}</b></span><span>Provider <b>${esc(s.asset_provider || s.provider)}</b>${s.native_ai === 0 ? " (motion-graphics fallback, not AI)" : ""}</span></div>
        ${s.lyrics ? `<p class="ps-note">“${esc(s.lyrics)}”</p>` : ""}${s.error ? `<div class="ps-err">${esc(s.error)}</div>` : ""}</div>
      <div>
        <div class="ps-field"><span class="ps-label">Image prompt</span><textarea class="ps-textarea" id="sc-img">${esc(s.image_prompt)}</textarea></div>
        <div class="ps-field"><span class="ps-label">Video prompt</span><textarea class="ps-textarea" style="min-height:70px" id="sc-vid">${esc(s.video_prompt)}</textarea></div>
        <div class="ps-field"><span class="ps-label">Negative prompt</span><input class="ps-input" id="sc-neg" value="${esc(s.negative_prompt)}"></div>
        <div class="ps-grid g2" style="gap:10px">
          <div class="ps-field"><span class="ps-label">Camera</span><select class="ps-select" id="sc-cam">${moves.map((m) => `<option ${m === s.camera_move ? "selected" : ""}>${m}</option>`).join("")}</select></div>
          <div class="ps-field"><span class="ps-label">Transition</span><select class="ps-select" id="sc-tr">${trans.map((m) => `<option ${m === s.transition ? "selected" : ""}>${m}</option>`).join("")}</select></div>
        </div>
        <div class="ps-row">
          <button class="ps-btn ps-btn-sm" data-sa="save">Save</button>
          <button class="ps-btn ps-btn-sm ps-btn-primary" data-sa="regen">Save & regenerate</button>
          <label class="ps-btn ps-btn-sm">Replace image<input type="file" accept="image/*" id="sc-file" hidden></label>
          <button class="ps-btn ps-btn-sm" data-sa="left">◀ Move</button><button class="ps-btn ps-btn-sm" data-sa="right">Move ▶</button>
        </div>
        <p class="ps-note">Saving camera/transition then “Re-render” re-edits without new generation.</p>
      </div></div>`;
  }

  async function onDetailClick(e) {
    const a = e.target.closest("[data-a]");
    if (a) {
      await act(() => api(`projects/${S.sel}/${a.dataset.a}`, { method: "POST", body: {} }), label(a.dataset.a) + " ✓");
      return renderDetail();
    }
    const sc = e.target.closest("[data-sid]");
    if (sc) { S.sceneSel = +sc.dataset.sid === S.sceneSel ? null : +sc.dataset.sid; return renderDetail(); }
    const sa = e.target.closest("[data-sa]");
    if (!sa) return;
    const sid = S.sceneSel, body = { image_prompt: $("#sc-img").value, video_prompt: $("#sc-vid").value, negative_prompt: $("#sc-neg").value,
      camera_move: $("#sc-cam").value, transition: $("#sc-tr").value };
    if (sa.dataset.sa === "save") await act(() => api(`scenes/${sid}`, { method: "PATCH", body }), "Scene saved");
    if (sa.dataset.sa === "regen") { await api(`scenes/${sid}`, { method: "PATCH", body }); await act(() => api(`scenes/${sid}/regenerate`, { method: "POST", body: {} }), "Regenerating scene"); }
    if (sa.dataset.sa === "left" || sa.dataset.sa === "right") {
      const ids = S.detail.scenes.map((s) => s.id), i = ids.indexOf(sid), j = sa.dataset.sa === "left" ? i - 1 : i + 1;
      if (j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      await act(() => api(`projects/${S.sel}/reorder`, { method: "POST", body: { scene_ids: ids } }), "Reordered — re-rendering");
    }
    renderDetail();
  }

  function bindDrag(tl) {
    let dragId = null;
    tl.addEventListener("dragstart", (e) => { const t = e.target.closest("[data-sid]"); dragId = +t.dataset.sid; t.classList.add("drag"); });
    tl.addEventListener("dragover", (e) => e.preventDefault());
    tl.addEventListener("drop", async (e) => {
      e.preventDefault();
      const t = e.target.closest("[data-sid]"); if (!t || dragId == null) return;
      const ids = S.detail.scenes.map((s) => s.id), from = ids.indexOf(dragId), to = ids.indexOf(+t.dataset.sid);
      ids.splice(to, 0, ids.splice(from, 1)[0]);
      await act(() => api(`projects/${S.sel}/reorder`, { method: "POST", body: { scene_ids: ids } }), "Reordered — re-rendering");
      renderDetail();
    });
    root.addEventListener("change", async (e) => {
      if (e.target.id !== "sc-file" || !e.target.files[0]) return;
      const fd = new FormData(); fd.append("image", e.target.files[0]);
      await act(() => upload(`scenes/${S.sceneSel}/replace`, fd), "Image replaced — re-rendering");
      renderDetail();
    }, { once: true });
  }

  function drawEnergy(a) {
    const c = $("#ps-energy"); if (!c) return;
    const dpr = window.devicePixelRatio || 1; c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr;
    const g = c.getContext("2d"), D = a.duration;
    a.sections.forEach((s, i) => { g.fillStyle = i % 2 ? "rgba(124,58,237,.10)" : "rgba(124,58,237,.04)"; g.fillRect((s.start / D) * c.width, 0, ((s.end - s.start) / D) * c.width, c.height); });
    g.beginPath(); g.moveTo(0, c.height);
    a.energy_curve.forEach(([t, v]) => g.lineTo((t / D) * c.width, c.height - v * c.height * 0.92));
    g.lineTo(c.width, c.height); g.closePath();
    const gr = g.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(0, "rgba(167,139,250,.8)"); gr.addColorStop(1, "rgba(124,58,237,.05)");
    g.fillStyle = gr; g.fill();
  }

  /* ================================================================ LIBRARY */
  async function renderLibrary(v) {
    const lib = (S.lib = await api("library"));
    const groups = {};
    lib.forEach((x) => { const k = `${x.artist || "Unknown"} — ${x.album || "Singles"}`; (groups[k] = groups[k] || []).push(x); });
    v.innerHTML = `
    <div class="ps-head"><div><h1>Video Library</h1><p>Completed music videos, by artist, album and release date.</p></div>
      <button class="ps-btn" id="ps-batch">Approve selected</button></div>
    ${lib.length ? "" : `<div class="ps-card ps-empty"><b>No finished videos yet</b>They appear here after editing and QC.</div>`}
    ${Object.entries(groups).map(([g, items]) => `<div class="ps-lib-group"><h2>${esc(g)}</h2><div class="ps-grid g3">${items.map(vidCard).join("")}</div></div>`).join("")}`;
    v.onclick = async (e) => {
      const b = e.target.closest("[data-l]"); if (!b) return;
      const id = +b.dataset.id;
      if (b.dataset.l === "approve") { await act(() => api(`projects/${id}/approve`, { method: "POST", body: {} }), "Approved for publication"); renderLibrary(v); }
      if (b.dataset.l === "edit") { S.sel = id; go("production"); }
      if (b.dataset.l === "publish") { S.distProject = id; go("distribution"); }
      if (b.dataset.l === "package") { const r = await act(() => api(`projects/${id}/package`)); if (r) window.open(r.url, "_blank"); }
    };
    $("#ps-batch").onclick = async () => {
      const ids = $$(".ps-lib-sel:checked").map((x) => +x.value);
      if (!ids.length) return toast("Select videos first");
      await act(() => api("approve", { method: "POST", body: { project_ids: ids } }), `Approved ${ids.length}`);
      renderLibrary(v);
    };
  }

  function vidCard(x) {
    const d = x.downloads, dl = (k, l) => (d[k] ? `<a class="ps-btn ps-btn-sm" href="${esc(d[k])}&download=1">${l}</a>` : "");
    const clips = Object.keys(d).filter((k) => k.startsWith("clip_") || k === "highlight_60s");
    return `<div class="ps-card ps-vid">
      <video controls preload="none" playsinline poster="${esc(x.thumbnail_url || "")}" src="${esc(x.video_url)}"></video>
      <div class="ps-vid-body">
        <div class="ps-row" style="justify-content:space-between"><div><h3>${esc(x.title)}</h3><span class="ps-note">${esc(x.artist || "")} · ${esc((x.released || "").slice(0, 10))}</span></div>
          <input type="checkbox" class="ps-check ps-lib-sel" value="${x.id}" title="Select for batch approval"></div>
        <div class="ps-meta"><span>Length <b>${fmtT(x.duration)}</b></span><span>Res <b>${esc(x.resolution)}</b></span><span>QC <b>${x.quality_score ?? "–"}</b></span><span>Cost <b>${usd(x.spent_usd)}</b></span></div>
        ${x.approved_at ? pill("completed", "Approved") : pill("requires_approval", "Awaiting approval")}
        <div class="ps-dl">${dl("master_16x9", "Video 16:9")}${dl("vertical_9x16", "9:16")}${dl("square_1x1", "1:1")}${dl("thumbnail", "Thumbnail")}${dl("srt", "Subtitles")}</div>
        <details style="margin-top:10px"><summary class="ps-note">Promotional clips (${clips.length})</summary><div class="ps-dl">${clips.map((k) => dl(k, k.replace(/_/g, " "))).join("")}</div></details>
        <div class="ps-row" style="margin-top:12px">
          ${x.approved_at ? `<button class="ps-btn ps-btn-sm ps-btn-primary" data-l="publish" data-id="${x.id}">Publish</button>` : `<button class="ps-btn ps-btn-sm ps-btn-primary" data-l="approve" data-id="${x.id}">Approve</button>`}
          <button class="ps-btn ps-btn-sm" data-l="edit" data-id="${x.id}">Edit project</button>
          <button class="ps-btn ps-btn-sm" data-l="package" data-id="${x.id}">Release package</button></div>
      </div></div>`;
  }

  /* =========================================================== DISTRIBUTION */
  async function renderDistribution(v) {
    const lib = await api("library");
    const ready = lib.filter((x) => x.stage === "READY_FOR_APPROVAL" || x.stage === "PUBLISHING" || x.stage === "PUBLISHED");
    if (!S.distProject && ready.length) S.distProject = ready[0].id;
    const accounts = await api("accounts");
    const pub = S.distProject ? await api("publishing?project_id=" + S.distProject) : { jobs: [], metadata: null };
    const proj = lib.find((x) => x.id === S.distProject);
    const jobs = Object.fromEntries(pub.jobs.map((j) => [j.platform, j]));
    v.innerHTML = `
    <div class="ps-head"><div><h1>Distribution</h1><p>Nothing publishes until the video is approved.</p></div>
      <select class="ps-select" id="ps-dproj" style="max-width:320px">${ready.map((x) => `<option value="${x.id}" ${x.id === S.distProject ? "selected" : ""}>${esc(x.title)} — ${x.approved_at ? "approved" : "not approved"}</option>`).join("")}</select></div>
    ${!proj ? `<div class="ps-card ps-empty"><b>No videos ready</b>Videos appear here once they pass QC.</div>` : `
    <div class="ps-card" style="margin-bottom:16px"><div class="ps-row" style="justify-content:space-between">
      <div>${proj.approved_at ? pill("completed", "Approved " + proj.approved_at) : pill("requires_approval", "Approval required — approve in Video Library")}</div>
      <div class="ps-row"><button class="ps-btn ps-btn-primary" id="ps-pub-sel" ${proj.approved_at ? "" : "disabled"}>Publish selected</button>
        <button class="ps-btn" id="ps-pub-all" ${proj.approved_at ? "" : "disabled"}>Publish all authorized</button>
        <button class="ps-btn" id="ps-pkg">Download release package</button></div></div></div>
    <div class="ps-grid g3">${accounts.map((a) => platCard(a, jobs[a.platform])).join("")}</div>`}
    <div class="ps-card" style="margin-top:16px"><span class="ps-label">Connect YouTube (official Data API v3 · OAuth)</span>
      <p class="ps-note">Create an OAuth client in Google Cloud (YouTube Data API v3 enabled), add the redirect URI shown after saving, then authorize. Uploads default to <b>private</b>.</p>
      <div class="ps-grid g2" style="gap:10px"><input class="ps-input" id="yt-id" placeholder="OAuth client ID"><input class="ps-input" id="yt-secret" type="password" placeholder="OAuth client secret"></div>
      <button class="ps-btn" id="yt-go" style="margin-top:10px">Save & authorize</button></div>`;

    const sel = $("#ps-dproj"); if (sel) sel.onchange = () => { S.distProject = +sel.value; renderDistribution(v); };
    const chosen = () => $$(".ps-plat-sel:checked").map((x) => x.value);
    const doPub = async (body) => {
      const plats = body.platforms || [];
      if (plats.includes("wordpress") || body.all_authorized) {
        await act(async () => {
          const r = await fetch(CFG.rest + "wp-publish/" + S.distProject, { method: "POST", headers: { "X-WP-Nonce": CFG.nonce }, credentials: "same-origin" });
          const d = await r.json();
          if (!r.ok) throw new Error(d.message || d.detail || "WordPress upload failed");
          return d;
        }, "WordPress media library: uploaded");
        body = { ...body, platforms: plats.filter((p) => p !== "wordpress") };
      }
      if ((body.platforms && body.platforms.length) || body.all_authorized) await act(() => api(`projects/${S.distProject}/publish`, { method: "POST", body }), "Publishing started");
      renderDistribution(v);
    };
    if ($("#ps-pub-sel")) $("#ps-pub-sel").onclick = () => (chosen().length ? doPub({ platforms: chosen() }) : toast("Select platforms"));
    if ($("#ps-pub-all")) $("#ps-pub-all").onclick = () => doPub({ all_authorized: true, platforms: ["wordpress"] });
    if ($("#ps-pkg")) $("#ps-pkg").onclick = async () => { const r = await act(() => api(`projects/${S.distProject}/package`)); if (r) window.open(r.url, "_blank"); };
    $("#yt-go").onclick = async () => {
      const r = await act(() => api("accounts/youtube", { method: "POST", body: { client_id: $("#yt-id").value, client_secret: $("#yt-secret").value } }));
      if (r) { toast("Redirect URI: " + r.redirect_uri); window.open(r.auth_url, "_blank"); }
    };
    v.onclick = async (e) => {
      const b = e.target.closest("[data-pj]"); if (!b) return;
      const jid = +b.dataset.id;
      if (b.dataset.pj === "retry") { await act(() => api(`publishing/${jid}/retry`, { method: "POST", body: {} }), "Retrying"); renderDistribution(v); }
      if (b.dataset.pj === "save") {
        const c = b.closest(".ps-plat");
        await act(() => api(`publishing/${jid}`, { method: "PATCH", body: { caption: $(".pj-cap", c).value, hashtags: $(".pj-tags", c).value, title: $(".pj-title", c).value } }), "Metadata saved");
      }
    };
  }

  function platCard(a, j) {
    j = j || {};
    return `<div class="ps-card ps-plat">
      <div class="ps-plat-h"><label class="ps-row"><input type="checkbox" class="ps-check ps-plat-sel" value="${a.platform}"><b>${esc(a.label)}</b></label>${pill(a.status)}</div>
      <div class="ps-kv"><span>Account</span><b>${esc(a.account_name || "—")}</b><span>Method</span><b>${esc(a.direct_method || "Ready-to-upload package")}</b>
        <span>Permissions</span><b>${esc(a.permissions || (a.status === "plugin" ? "media library (this site)" : "—"))}</b>
        <span>Video</span><b>${esc(j.output || "—")}</b><span>Status</span><b>${j.status ? pill(j.status) : "—"}</b>
        ${j.published_url ? `<span>URL</span><b><a href="${esc(j.published_url)}" target="_blank" rel="noopener">${esc(j.published_url)}</a></b>` : ""}</div>
      ${a.requirement ? `<p class="ps-note">${esc(a.requirement)}</p>` : ""}
      <div class="ps-bar"><i style="width:${j.progress || 0}%"></i></div>
      ${j.error ? `<div class="ps-err">${esc(j.error)}</div>` : ""}
      ${j.id ? `<input class="ps-input pj-title" value="${esc(j.title || "")}" placeholder="Title">
      <textarea class="ps-textarea pj-cap" style="min-height:80px">${esc(j.caption || j.description || "")}</textarea>
      <input class="ps-input pj-tags" value="${esc(j.hashtags || "")}">
      <div class="ps-row"><button class="ps-btn ps-btn-sm" data-pj="save" data-id="${j.id}">Save metadata</button>
        ${j.status === "failed" ? `<button class="ps-btn ps-btn-sm" data-pj="retry" data-id="${j.id}">Retry upload</button>` : ""}</div>` : ""}
    </div>`;
  }

  /* ============================================================= RESOURCES */
  async function renderResources(v) {
    const r = await api("providers");
    v.innerHTML = `
    <div class="ps-head"><div><h1>AI Resources</h1><p>Real provider status. Paid requests are always refused.</p></div><button class="ps-btn" id="ps-refresh">Re-check providers</button></div>
    <button class="ps-estop ${r.emergency_stop ? "on" : ""}" id="ps-estop" style="margin-bottom:16px">${r.emergency_stop ? "EMERGENCY STOP ACTIVE — TAP TO RESUME GENERATION" : "EMERGENCY STOP — PAUSE ALL GENERATION"}</button>
    <div class="ps-grid g4" style="margin-bottom:16px">
      <div class="ps-card"><div class="ps-stat">${usd(r.total_spent_usd)}<small>Actual generation spend</small></div></div>
      <div class="ps-card"><div class="ps-stat">${r.jobs_today}<small>Generation requests today</small></div></div>
      <div class="ps-card"><div class="ps-stat">${r.refused_today}<small>Refused by zero-cost gate</small></div></div>
      <div class="ps-card"><div class="ps-stat">${r.providers.filter((p) => p.status === "available" && p.enabled).length}<small>Providers available now</small></div></div>
    </div>
    <div class="ps-grid g3" style="margin-top:16px">${r.providers.map(provCard).join("")}</div>`;
    $("#ps-refresh").onclick = async () => { $("#ps-refresh").disabled = true; await act(() => api("providers?refresh=1"), "Providers re-checked"); renderResources(v); };
    $("#ps-estop").onclick = async () => { await act(() => api("emergency-stop", { method: "POST", body: { on: !r.emergency_stop } }), r.emergency_stop ? "Generation resumed" : "Emergency stop engaged"); renderResources(v); updateEstop(); };
    v.onchange = async (e) => {
      const t = e.target.closest("[data-prov]"); if (!t) return;
      await act(() => api("providers/" + t.dataset.prov, { method: "PATCH", body: { enabled: t.checked } }), (t.checked ? "Enabled " : "Disabled ") + t.dataset.prov);
    };
  }

  function provCard(p) {
    return `<div class="ps-card ps-plat">
      <div class="ps-plat-h"><b>${esc(p.name)}</b>${pill(p.status)}</div>
      <div class="ps-kv"><span>Type</span><b>${esc(p.kind)}</b><span>Models</span><b>${esc(p.models)}</b>
        <span>Status</span><b>${esc(p.status_detail || "—")}</b>
        <span>Quota left</span><b>${p.quota_remaining == null ? "n/a" : p.quota_remaining + " today (local cap)"}</b>
        <span>Active jobs</span><b>${p.active_jobs}</b><span>Used today</span><b>${p.used_today}</b>
        <span>License</span><b>${esc(p.license)}</b><span>Hardware</span><b>${esc(p.hardware)}</b>
        <span>Spend</span><b>${usd(p.spent_usd)}</b><span>Worker</span><b>${p.callable_from_worker ? "callable" : "catalog / MCP only"}</b></div>
      <div class="ps-toggle-row" style="border:0"><div>Enabled</div><label class="ps-switch"><input type="checkbox" data-prov="${esc(p.id)}" ${p.enabled ? "checked" : ""} ${p.callable_from_worker ? "" : "disabled"}><span></span></label></div>
    </div>`;
  }

  async function updateEstop() {
    try {
      const m = await api("meta");
      S.meta = m;
      const el = $("#ps-estop-mini");
      if (el) el.innerHTML = m.emergency_stop ? pill("failed", "Emergency stop") : pill("completed", `Spend ${usd(m.total_spent_usd)}`);
    } catch (e) { /* */ }
  }

  /* ---------------------------------------------------------------- live */
  let es, refreshT;
  async function connectLive() {
    try {
      const { url } = await api("stream-url");
      es = new EventSource(url);
      es.onopen = () => setLive(true);
      es.onerror = () => { setLive(false); es.close(); setTimeout(connectLive, 5000); };
      const handler = (ev) => {
        let d = {};
        try { d = JSON.parse(ev.data); } catch (e) { /* */ }
        if (S.tab === "production" && (!d.project_id || d.project_id === S.sel || ev.type === "stage")) {
          clearTimeout(refreshT);
          refreshT = setTimeout(() => {
            if (S.tab !== "production" || document.activeElement && /TEXTAREA|INPUT|SELECT/.test(document.activeElement.tagName)) return;
            renderProduction($("#ps-view"));
          }, 700);
        }
        if (ev.type === "emergency_stop") updateEstop();
        if (S.tab === "distribution" && /publish/.test(ev.type)) { clearTimeout(refreshT); refreshT = setTimeout(() => renderDistribution($("#ps-view")), 700); }
      };
      ["stage", "agent", "scene", "render", "edit_progress", "generation", "error", "publish", "publish_progress", "approved", "emergency_stop", "character_sheet"].forEach((t) => es.addEventListener(t, handler));
    } catch (e) { setTimeout(connectLive, 8000); }
  }
  function setLive(on) {
    S.live = on;
    $$(".ps-live").forEach((x) => { x.classList.toggle("on", on); if (x.id === "ps-live2") x.lastChild.textContent = on ? "Live" : "Reconnecting…"; });
  }

  shell();
  window.addEventListener("hashchange", () => { const t = location.hash.slice(1); if (t !== S.tab && TABS.some(([k]) => k === t)) go(t); });
  go(TABS.some(([k]) => k === S.tab) ? S.tab : "studio");
  updateEstop();
  connectLive();
})();
