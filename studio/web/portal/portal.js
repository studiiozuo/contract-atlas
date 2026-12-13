// Customer portal: onboarding, uploads, tracking, storyboard sign-off, review, revisions.
const token = location.pathname.split("/").pop();
const app = document.getElementById("app");
const e = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function call(method, path, body, isForm) {
  const opt = { method, headers: {} };
  if (body !== undefined) { if (isForm) opt.body = body; else { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); } }
  const r = await fetch(`/api/portal/${token}${path}`, opt);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || d.detail || "Something went wrong");
  return d;
}

const QUESTIONS = [
  ["marketing_objective", "What should this video achieve?", "e.g. more online orders, promote a new service, announce a grand opening"],
  ["target_customer", "Who is your ideal customer?", "Age, location, what they care about"],
  ["key_messages", "Key messages (one per line)", "The 2–3 things viewers must remember"],
  ["animation_style", "Animation style you like", "e.g. bright 2D cartoon, clean motion graphics, cinematic 3D look — links welcome"],
  ["voiceover_preferences", "Voiceover preferences", "Voice gender/age/accent/energy, or “no voiceover”"],
  ["call_to_action", "Call to action", "Exactly what viewers should do, e.g. “Order at example.com”"],
  ["brand_notes", "Brand notes", "Colours, fonts, words to use or avoid"],
  ["website", "Website or social page", ""],
];

async function load() {
  let d;
  try { d = await call("GET", ""); } catch (err) { app.innerHTML = `<h1>Project not found</h1><p class="muted">${e(err.message)}</p>`; return; }
  const idx = d.stages.findIndex((s) => s.id === d.stage);
  let html = `<p class="eyebrow">${e(d.package)} · ${d.duration}-second animation</p><h1>${e(d.title)}</h1>
    <ul class="steps">${d.stages.map((s, i) => `<li class="${i < idx ? "done" : i === idx ? "now" : ""}">${e(s.label)}</li>`).join("")}</ul>`;

  if (d.onboarding_open) {
    const formats = d.formats_available.map((f) => `<label class="check"><input type="checkbox" name="formats" value="${f}" checked> ${f} ${f === "16:9" ? "(YouTube, website)" : f === "9:16" ? "(Reels, TikTok, Stories)" : "(feeds)"}</label>`).join("");
    const extras = d.extra_formats ? ["1:1", "4:5", "9:16", "16:9"].filter((f) => !d.formats_available.includes(f)).map((f) => `<label class="check"><input type="checkbox" name="formats" value="${f}"> ${f} (add-on)</label>`).join("") : "";
    html += `<div class="card"><h2 style="margin-top:0">1. Upload your brand assets</h2><p class="muted">Logo (vector or high-res PNG), brand guidelines, product photos.</p>
      <form id="upload"><div class="grid"><div><label>Type</label><select name="kind"><option value="logo">Logo</option><option value="brand_guidelines">Brand guidelines</option><option value="product_photo">Product photo</option><option value="other">Other</option></select></div>
      <div><label>File</label><input type="file" name="file" required></div></div><p><button class="btn ghost">Upload</button></p></form>
      <div>${d.assets.map((a) => `<div class="ok">✓ ${e(a.kind.replace("_", " "))}: ${e(a.filename)}</div>`).join("") || '<span class="muted">Nothing uploaded yet.</span>'}</div></div>
      <form id="onboard" class="card"><h2 style="margin-top:0">2. Tell us about your project</h2>
      ${QUESTIONS.map(([k, q, h]) => `<label>${q} <span class="hint">${h}</span></label><textarea name="${k}" ${["marketing_objective", "call_to_action"].includes(k) ? "required" : ""}></textarea>`).join("")}
      <label>Video formats</label>${formats}${extras}
      <label class="check" style="margin-top:18px"><input type="checkbox" name="permissions_confirmed" required> I confirm I own or am authorised to use every logo, photo and asset I upload, and I allow the studio to use them to produce this video.</label>
      <p><button class="btn">Submit and start production</button></p></form>`;
  } else {
    html += `<div class="card"><b>Thanks — we have your brief.</b> <span class="muted">You'll get an email when there's something to review.</span></div>`;
  }

  if (d.storyboard && !d.storyboard_decided) {
    html += `<h2>Review your storyboard</h2>${d.storyboard.scenes.map((s) => `<div class="card"><b>Scene ${s.number}</b> · ${s.duration}s<br>${e(s.character_actions)} — ${e(s.environment)}<br><span class="muted">${e(s.dialogue)}</span></div>`).join("")}
      <form id="sb" class="card"><label>Notes (optional)</label><textarea name="notes"></textarea><p><button class="btn" name="d" value="1">Approve storyboard</button> <button class="btn ghost" name="d" value="0">Request changes</button></p></form>`;
  }

  if (d.review) {
    html += `<h2>Your video</h2>${Object.entries(d.review).map(([f, url]) => `<div class="card"><b>${e(f)}</b><video controls preload="metadata" src="${e(url)}"></video><p><a href="${e(url)}" download>Download ${e(f)}</a></p></div>`).join("")}
      <form id="rev" class="card"><label>Request a revision <span class="hint">${d.revisions_used} of ${d.revisions_allowed} included revisions used${d.revisions_used >= d.revisions_allowed ? " — additional revisions are billed as an add-on" : ""}</span></label>
      <textarea name="notes" required placeholder="What should change? Timestamps help."></textarea><p><button class="btn ghost">Send revision request</button></p></form>
      <div class="card"><label class="check"><input type="checkbox" id="portfolio" ${d.portfolio_permission ? "checked" : ""}> You may feature this video in the studio's public portfolio. (Optional — we never publish without this.)</label></div>`;
  }
  app.innerHTML = html;
  wire();
}

function flash(msg, ok = true) {
  const n = document.createElement("div");
  n.className = "notice";
  n.style.cssText = `position:fixed;bottom:20px;left:50%;transform:translateX(-50%);${ok ? "background:#ecfdf5;border-color:#a7f3d0" : ""}`;
  n.textContent = msg;
  document.body.appendChild(n);
  setTimeout(() => n.remove(), 5000);
}

function wire() {
  document.getElementById("upload")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try { await call("POST", "/assets", new FormData(ev.target), true); flash("Uploaded"); load(); } catch (err) { flash(err.message, false); }
  });
  document.getElementById("onboard")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const answers = Object.fromEntries(QUESTIONS.map(([k]) => [k, fd.get(k) || ""]));
    try { await call("POST", "/onboarding", { answers, formats: fd.getAll("formats"), permissions_confirmed: fd.has("permissions_confirmed") }); flash("Thank you! Production has started."); load(); }
    catch (err) { flash(err.message, false); }
  });
  document.getElementById("sb")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try { await call("POST", "/storyboard", { approve: ev.submitter?.value === "1", notes: new FormData(ev.target).get("notes") || "" }); flash("Thanks — recorded."); load(); }
    catch (err) { flash(err.message, false); }
  });
  document.getElementById("rev")?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try { const r = await call("POST", "/revision", { notes: new FormData(ev.target).get("notes") }); flash(r.billable ? "Received — this revision is beyond your included rounds; we'll send a quote." : "Revision request received."); load(); }
    catch (err) { flash(err.message, false); }
  });
  document.getElementById("portfolio")?.addEventListener("change", async (ev) => {
    try { await call("POST", "/portfolio", { granted: ev.target.checked }); flash(ev.target.checked ? "Thank you!" : "Permission withdrawn."); } catch (err) { flash(err.message, false); }
  });
}

load();
