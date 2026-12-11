// Contract Atlas — iPhone home-screen widget for the Scriptable app (https://scriptable.app).
// Setup: fill in the two values below, then add a Scriptable widget to your home screen and
// choose this script. Works in small, medium and large sizes. See README → "iPhone home-screen widget".

const APP_URL = "https://your-contract-atlas.vercel.app"; // your deployed app, no trailing slash
const WIDGET_TOKEN = "paste-your-WIDGET_TOKEN-here";       // same value as WIDGET_TOKEN in Vercel

const C = {
  bg: new Color("#0B1220"),
  card: new Color("#141E33"),
  text: new Color("#F2F5FA"),
  dim: new Color("#8A96AD"),
  accent: new Color("#4F8CFF"),
  warn: new Color("#FFB547"),
  urgent: new Color("#FF5C6C"),
  ok: new Color("#3DD68C"),
};

async function load() {
  const req = new Request(`${APP_URL}/api/widget`);
  req.headers = { Authorization: `Bearer ${WIDGET_TOKEN}` };
  req.timeoutInterval = 20;
  const data = await req.loadJSON();
  const status = req.response && req.response.statusCode;
  if (status !== 200) throw new Error(data && data.error ? data.error : `HTTP ${status}`);
  return data;
}

function dueText(days) {
  if (days === undefined || days === null) return "no deadline";
  if (days <= 0) return "due today";
  if (days === 1) return "1 day left";
  return `${days} days left`;
}
function dueColor(days) {
  if (days === undefined || days === null) return C.dim;
  if (days <= 2) return C.urgent;
  if (days <= 7) return C.warn;
  return C.dim;
}

function text(stack, value, size, color, weight = "regular", lines = 1) {
  const t = stack.addText(String(value));
  t.font = weight === "bold" ? Font.boldSystemFont(size) : weight === "semibold" ? Font.semiboldSystemFont(size) : Font.systemFont(size);
  t.textColor = color;
  t.lineLimit = lines;
  t.minimumScaleFactor = 0.8;
  return t;
}

function header(w, data) {
  const h = w.addStack();
  h.centerAlignContent();
  text(h, "CONTRACT ATLAS", 11, C.accent, "bold");
  h.addSpacer();
  const time = new Date(data.generatedAt);
  text(h, time.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), 10, C.dim);
}

function stat(row, value, label, color) {
  const s = row.addStack();
  s.layoutVertically();
  text(s, value, 22, color, "bold");
  text(s, label, 10, C.dim);
}

function item(w, it, compact) {
  const s = w.addStack();
  s.layoutHorizontally();
  s.centerAlignContent();
  s.backgroundColor = C.card;
  s.cornerRadius = 8;
  s.setPadding(5, 8, 5, 8);
  s.url = APP_URL + it.path;
  const badge = s.addStack();
  badge.size = new Size(26, 20);
  badge.cornerRadius = 5;
  badge.backgroundColor = it.score >= 80 ? C.ok : it.score >= 70 ? C.accent : C.dim;
  badge.centerAlignContent();
  text(badge, it.score, 11, C.bg, "bold");
  s.addSpacer(8);
  const body = s.addStack();
  body.layoutVertically();
  text(body, it.title, compact ? 12 : 13, C.text, "semibold");
  const meta = body.addStack();
  text(meta, it.buyer, 10, C.dim);
  meta.addSpacer(6);
  text(meta, dueText(it.daysLeft), 10, dueColor(it.daysLeft), "semibold");
  s.addSpacer();
}

function small(w, data) {
  header(w, data);
  w.addSpacer(6);
  text(w, data.openCount, 34, C.text, "bold");
  text(w, `open · ${data.verifiedOpenCount} verified`, 11, C.dim);
  w.addSpacer(6);
  text(w, `${data.dueThisWeek} due this week`, 12, data.dueThisWeek ? C.warn : C.dim, "semibold");
  w.addSpacer();
  const top = data.top[0];
  if (top) {
    text(w, top.title, 11, C.text, "semibold", 2);
    text(w, dueText(top.daysLeft), 10, dueColor(top.daysLeft));
    w.url = APP_URL + top.path;
  } else {
    text(w, "No actionable bids", 11, C.dim);
  }
}

function list(w, data, count) {
  header(w, data);
  w.addSpacer(6);
  const row = w.addStack();
  stat(row, data.openCount, "open", C.text);
  row.addSpacer();
  stat(row, data.verifiedOpenCount, "verified", C.ok);
  row.addSpacer();
  stat(row, data.dueThisWeek, "due ≤7 days", data.dueThisWeek ? C.warn : C.dim);
  w.addSpacer(8);
  const items = data.top.slice(0, count);
  if (!items.length) text(w, "No actionable bids right now", 12, C.dim);
  items.forEach((it, i) => {
    if (i) w.addSpacer(4);
    item(w, it, count <= 2);
  });
  w.addSpacer();
}

function errorWidget(w, message) {
  text(w, "CONTRACT ATLAS", 11, C.accent, "bold");
  w.addSpacer(6);
  text(w, "Couldn't load", 14, C.text, "semibold");
  text(w, message, 11, C.urgent, "regular", 3);
  w.addSpacer();
  text(w, "Check APP_URL and WIDGET_TOKEN", 10, C.dim, "regular", 2);
}

async function build() {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(12, 12, 12, 12);
  w.url = APP_URL;
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000); // iOS decides the exact time
  const family = config.widgetFamily || "medium";
  try {
    const data = await load();
    if (family === "small") small(w, data);
    else if (family === "large") list(w, data, 5);
    else list(w, data, 2);
  } catch (e) {
    errorWidget(w, e.message || String(e));
  }
  return w;
}

const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
