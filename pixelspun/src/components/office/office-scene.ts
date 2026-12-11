/**
 * Imperative PixiJS v8 scene for the virtual office.
 *
 * This module touches `window`/WebGL and must only be loaded on the client
 * (it is dynamically imported from inside a React effect).
 */
import {
  Application,
  Color,
  Container,
  Graphics,
  Rectangle,
  Text,
  type ColorSource,
  type Ticker,
} from "pixi.js";

import {
  DEPARTMENT_NAMES,
  DEPARTMENT_ORDER,
  OFFICE_LEVEL_NAMES,
  STATUS_LABELS,
  clampLevel,
  isWorkingStatus,
  type AgentStatus,
  type DepartmentKey,
  type OfficeAgent,
  type VirtualOfficeProps,
} from "./office-types";

// ---------------------------------------------------------------------------
// World constants (16px tile grid, 40 x 25 tiles = 16:10)
// ---------------------------------------------------------------------------

export const WORLD_W = 640;
export const WORLD_H = 400;
const TILE = 16;
const ROOM_W = 128;
const ROOM_H = 128;
const ROOMS_Y = 32;
const LOUNGE_Y = ROOMS_Y + ROOM_H * 2; // 288
const OFFICE_BOTTOM = 384;
const LOUNGE_RIGHT = 416; // right of this: bed / kitchen / server room
const WALK_SPEED = 60; // px per second
const FONT = "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace";

const C = {
  bg: 0x080d17,
  floorA: 0x111a2b,
  floorB: 0x16223a,
  floorC: 0x131e32,
  wall: 0x26354a,
  wallLight: 0x334761,
  accent: 0x39f5ac,
  secondary: 0x38bdf8,
  warning: 0xfbbf24,
  error: 0xf87171,
  text: 0xf4f7fa,
  muted: 0x8796ac,
  deskTop: 0x34486a,
  deskSide: 0x24334c,
  screen: 0x0b1220,
  bezel: 0x0e1626,
  plant: 0x2fb67c,
  plantDark: 0x1d7a52,
  pot: 0x8a5a3c,
  wood: 0x6b4f33,
  box: 0x8b6b3e,
  boxDark: 0x6e5330,
  gold: 0xd4af37,
  carpet: 0x1e1b3a,
  carpetEdge: 0x2b2650,
  legs: 0x1b2333,
  grey: 0x8a8f98,
};

type Pt = { x: number; y: number };

const TYPING: ReadonlySet<AgentStatus> = new Set(["PROCESSING", "RESEARCHING", "ANALYZING"]);
const DEMO_STATUSES: readonly AgentStatus[] = [
  "IDLE",
  "RESEARCHING",
  "ANALYZING",
  "PROCESSING",
  "RENDERING",
  "REVIEWING",
  "WAITING_FOR_APPROVAL",
  "PUBLISHING",
  "RECONCILING",
  "COMPLETED",
  "IDLE",
  "PROCESSING",
];

function px(g: Graphics, x: number, y: number, w: number, h: number, color: ColorSource, alpha = 1): Graphics {
  return g.rect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)).fill({ color, alpha });
}

function toColor(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  try {
    return new Color(value).toNumber();
  } catch {
    return fallback;
  }
}

/** Deterministic pseudo random in [0,1) from integers. */
function hash(a: number, b = 0): number {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return ((h >>> 0) % 10000) / 10000;
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function roomOrigin(dept: DepartmentKey): Pt {
  const idx = Math.max(0, DEPARTMENT_ORDER.indexOf(dept));
  return { x: (idx % 5) * ROOM_W, y: ROOMS_Y + Math.floor(idx / 5) * ROOM_H };
}

/** Left x of desk slot i inside a room. */
function slotX(room: Pt, i: number): number {
  return room.x + 12 + (i % 3) * 36 + Math.floor(i / 3) * 6;
}

function seatPos(dept: DepartmentKey, i: number): Pt {
  const room = roomOrigin(dept);
  return { x: slotX(room, i) + 16, y: room.y + 64 + Math.floor(i / 3) * 2 };
}

function screenRect(dept: DepartmentKey, i: number): Rectangle {
  const room = roomOrigin(dept);
  return new Rectangle(slotX(room, i) + 10, room.y + 28, 12, 7);
}

function loungePos(i: number): Pt {
  const n = i % 12;
  const wrap = Math.floor(i / 12);
  const col = n % 6;
  const row = Math.floor(n / 6);
  return { x: 40 + col * 64 + wrap * 10, y: LOUNGE_Y + 44 + row * 34 };
}

// ---------------------------------------------------------------------------
// Agent view
// ---------------------------------------------------------------------------

interface AgentRuntime {
  status: AgentStatus;
  paused: boolean;
}

class AgentView {
  readonly root = new Container();
  readonly ring = new Graphics();
  readonly shadow = new Graphics();
  readonly figure = new Container();
  readonly body = new Graphics();
  readonly legs = new Graphics();
  readonly hands = new Graphics();
  readonly bubble = new Graphics();
  readonly label: Text;
  readonly screen = new Graphics();

  data: OfficeAgent;
  pos: Pt = { x: 0, y: 0 };
  target: Pt | null = null;
  path: Pt[] = [];
  placed = false;
  effective: AgentRuntime = { status: "IDLE", paused: false };
  statusSince = 0;
  jumpStart = -1;
  seat: { dept: DepartmentKey; slot: number } = { dept: "executive", slot: 0 };
  loungeIndex = 0;
  /** False when the seat has no screen (level 1 shares one laptop per zone). */
  hasMonitor = true;
  private avatarSig = "";
  private bubbleSig = "";
  private screenSig = "";
  selected = false;

  constructor(data: OfficeAgent, textResolution: number) {
    this.data = data;
    this.label = new Text({
      text: "",
      style: { fontFamily: FONT, fontSize: 9, fill: C.text, fontWeight: "600", align: "center" },
      resolution: textResolution,
      textureStyle: { scaleMode: "linear" },
    });
    this.label.anchor.set(0.5, 0);
    this.label.y = 2;

    this.figure.addChild(this.legs, this.body, this.hands);
    this.root.addChild(this.ring, this.shadow, this.figure, this.bubble, this.label);
    this.shadow.ellipse(0, 0, 6, 2).fill({ color: 0x000000, alpha: 0.35 });
    this.root.eventMode = "static";
    this.root.cursor = "pointer";
    this.root.hitArea = new Rectangle(-10, -24, 20, 38);
  }

  setData(data: OfficeAgent): void {
    this.data = data;
    const sig = `${data.avatar.skin}|${data.avatar.hair}|${data.avatar.shirt}|${data.avatar.accent}`;
    if (sig !== this.avatarSig) {
      this.avatarSig = sig;
      this.drawFigure();
    }
    const name = truncate(data.name || data.key, 12);
    if (this.label.text !== name) this.label.text = name;
  }

  private drawFigure(): void {
    const a = this.data.avatar;
    const skin = toColor(a.skin, 0xf1c27d);
    const hair = toColor(a.hair, 0x3b2a1a);
    const shirt = toColor(a.shirt, 0x38bdf8);
    const accent = toColor(a.accent, C.accent);
    const b = this.body.clear();
    // hair (top + sides)
    px(b, -4, -17, 8, 3, hair);
    px(b, -5, -15, 1, 4, hair);
    px(b, 4, -15, 1, 4, hair);
    // face
    px(b, -4, -14, 8, 6, skin);
    px(b, -4, -14, 8, 1, hair); // fringe
    px(b, -2, -12, 1, 2, 0x10151f);
    px(b, 1, -12, 1, 2, 0x10151f);
    // body / shirt
    px(b, -5, -8, 10, 6, shirt);
    px(b, -5, -8, 10, 1, new Color(shirt).multiply(0xdddddd).toNumber());
    // accent detail (tie / badge)
    px(b, -1, -8, 2, 4, accent);
    px(b, 2, -6, 2, 1, accent);
    // arms
    px(b, -6, -7, 1, 4, shirt);
    px(b, 5, -7, 1, 4, shirt);

    this.hands.clear();
    px(this.hands, -6, -3, 2, 2, skin);
    px(this.hands, 4, -3, 2, 2, skin);
    this.drawLegs(0);
  }

  drawLegs(frame: number): void {
    const g = this.legs.clear();
    if (frame === 0) {
      px(g, -4, -2, 3, 2, C.legs);
      px(g, 1, -2, 3, 2, C.legs);
    } else if (frame === 1) {
      px(g, -4, -2, 3, 1, C.legs);
      px(g, 1, -2, 3, 2, C.legs);
      px(g, -4, -1, 2, 1, C.legs);
    } else {
      px(g, -4, -2, 3, 2, C.legs);
      px(g, 1, -2, 3, 1, C.legs);
      px(g, 2, -1, 2, 1, C.legs);
    }
  }

  setSelected(sel: boolean): void {
    if (sel === this.selected && this.ring.visible === sel) return;
    this.selected = sel;
    this.ring.clear();
    if (sel) {
      this.ring.ellipse(0, 0, 10, 4).stroke({ width: 2, color: C.accent, alpha: 1 });
    }
    this.ring.visible = sel;
    this.label.style.fill = sel ? C.accent : C.text;
  }

  /** Redraws the speech/status bubble when the effective state changes. */
  drawBubble(now: number): void {
    const { status, paused } = this.effective;
    const showCheck = status === "COMPLETED" && now - this.statusSince < 4000;
    const blink = status === "RECONCILING" ? Math.floor(now / 400) % 2 : 0;
    const sig = `${status}|${paused}|${showCheck}|${blink}`;
    if (sig === this.bubbleSig) return;
    this.bubbleSig = sig;
    const g = this.bubble.clear();
    const box = (color: number) => {
      px(g, -5, -31, 11, 10, color);
      px(g, -4, -32, 9, 1, color);
      px(g, -4, -21, 9, 1, color);
      px(g, -1, -20, 2, 2, color);
    };
    const ink = C.bg;
    if (paused) {
      box(C.muted);
      px(g, -2, -29, 2, 6, ink);
      px(g, 2, -29, 2, 6, ink);
      return;
    }
    switch (status) {
      case "WAITING_FOR_APPROVAL":
        box(C.warning);
        px(g, 0, -30, 2, 5, ink);
        px(g, 0, -24, 2, 2, ink);
        break;
      case "BLOCKED":
        box(C.muted);
        px(g, -2, -29, 5, 5, ink);
        break;
      case "FAILED":
        box(C.error);
        for (let i = 0; i < 5; i++) {
          px(g, -2 + i, -29 + i, 1, 1, ink);
          px(g, 2 - i, -29 + i, 1, 1, ink);
        }
        break;
      case "PUBLISHING":
        // upload arrow
        px(g, 0, -31, 1, 1, C.secondary);
        px(g, -1, -30, 3, 1, C.secondary);
        px(g, -2, -29, 5, 1, C.secondary);
        px(g, -3, -28, 7, 1, C.secondary);
        px(g, -1, -27, 3, 5, C.secondary);
        px(g, -3, -21, 7, 1, C.secondary);
        break;
      case "RECONCILING":
        if (blink === 0) {
          g.circle(0, -26, 5).fill(C.warning);
          g.circle(0, -26, 4).stroke({ width: 1, color: 0xb7860b });
          // "$"
          px(g, 0, -30, 1, 9, 0x7a5a07);
          px(g, -2, -29, 4, 1, 0x7a5a07);
          px(g, -2, -28, 1, 1, 0x7a5a07);
          px(g, -2, -27, 4, 1, 0x7a5a07);
          px(g, 1, -26, 1, 1, 0x7a5a07);
          px(g, -2, -25, 4, 1, 0x7a5a07);
        }
        break;
      case "COMPLETED":
        if (showCheck) {
          box(C.accent);
          px(g, -3, -26, 1, 1, ink);
          px(g, -2, -25, 1, 1, ink);
          px(g, -1, -24, 1, 1, ink);
          px(g, 0, -25, 1, 1, ink);
          px(g, 1, -26, 1, 1, ink);
          px(g, 2, -27, 1, 1, ink);
          px(g, 3, -28, 1, 1, ink);
        }
        break;
      default:
        break;
    }
  }

  /** Monitor effects at the agent's own desk (only while seated & working). */
  drawScreen(now: number, seated: boolean): void {
    const { status, paused } = this.effective;
    const r = screenRect(this.seat.dept, this.seat.slot);
    const active = seated && this.hasMonitor && isWorkingStatus(status);
    const frame = Math.floor(now / 120);
    const sig = active ? `${status}|${paused}|${frame}|${r.x},${r.y}` : "off";
    if (sig === this.screenSig) return;
    this.screenSig = sig;
    const g = this.screen.clear();
    if (!active) return;
    const { x, y, width: w, height: h } = r;
    if (paused || status === "BLOCKED") {
      px(g, x, y, w, h, 0x2a313d);
      px(g, x + 4, y + 2, 1, 3, C.muted);
      px(g, x + 7, y + 2, 1, 3, C.muted);
      return;
    }
    switch (status) {
      case "PROCESSING":
      case "RESEARCHING":
      case "ANALYZING": {
        px(g, x, y, w, h, 0x0c1b1a);
        const color = status === "ANALYZING" ? C.secondary : C.accent;
        const scroll = Math.floor(now / 300);
        for (let line = 0; line < 3; line++) {
          const len = 3 + Math.floor(hash(scroll + line, this.data.key.length) * 8);
          px(g, x + 1, y + 1 + line * 2, len, 1, color, 0.85);
        }
        if (Math.floor(now / 400) % 2 === 0) px(g, x + 1 + 9, y + 5, 1, 1, C.text);
        break;
      }
      case "REVIEWING": {
        // footage flicker
        const f = Math.floor(now / 150);
        const tone = [0x1f3b5c, 0x2b4f3f, 0x4a2f4f, 0x1f3b5c][f % 4] ?? 0x1f3b5c;
        px(g, x, y, w, h, tone);
        px(g, x + 2 + (f % 5), y + 2, 3, 2, C.text, 0.6);
        px(g, x, y + h - 1, w, 1, 0x000000, 0.4);
        break;
      }
      case "RENDERING": {
        // editing timeline
        px(g, x, y, w, h, 0x10141f);
        px(g, x + 1, y + 1, 7, 1, C.secondary);
        px(g, x + 3, y + 3, 6, 1, 0xc084fc);
        px(g, x + 1, y + 5, 9, 1, C.accent);
        const head = Math.floor(now / 150) % w;
        px(g, x + head, y, 1, h, C.error);
        break;
      }
      case "PUBLISHING": {
        px(g, x, y, w, h, 0x0d1a2a);
        const p = Math.floor(now / 200) % 11;
        px(g, x + 1, y + 4, 10, 2, 0x1d2b40);
        px(g, x + 1, y + 4, p, 2, C.secondary);
        px(g, x + 5, y + 1, 2, 2, C.secondary);
        break;
      }
      case "RECONCILING": {
        px(g, x, y, w, h, 0x13160c);
        for (let row = 0; row < 3; row++) {
          px(g, x + 1, y + 1 + row * 2, 4, 1, C.muted);
          px(g, x + 7, y + 1 + row * 2, 4, 1, row === Math.floor(now / 400) % 3 ? C.warning : C.accent);
        }
        break;
      }
      case "WAITING_FOR_APPROVAL":
        px(g, x, y, w, h, 0x2a2210);
        if (Math.floor(now / 500) % 2 === 0) px(g, x + 5, y + 1, 2, 5, C.warning);
        break;
      case "FAILED":
        px(g, x, y, w, h, 0x2a1214);
        px(g, x + 3, y + 3, 6, 1, C.error);
        break;
      default:
        px(g, x, y, w, h, 0x12202f);
    }
  }

  destroy(): void {
    this.screen.destroy();
    this.root.destroy({ children: true });
  }
}

// ---------------------------------------------------------------------------
// Scene
// ---------------------------------------------------------------------------

export interface OfficeSceneOptions {
  onSelect: (key: string) => void;
  tooltip: HTMLDivElement | null;
}

export interface OfficeScene {
  update(props: VirtualOfficeProps): void;
  destroy(): void;
}

interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  life: number;
  w: number;
}

export async function createOfficeScene(host: HTMLElement, opts: OfficeSceneOptions): Promise<OfficeScene> {
  const app = new Application();
  const width0 = Math.max(1, host.clientWidth);
  try {
    await app.init({
      width: width0,
      height: Math.round((width0 * WORLD_H) / WORLD_W),
      background: C.bg,
      antialias: false,
      roundPixels: true,
      autoDensity: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      preference: "webgl",
    });
  } catch (err) {
    try {
      app.destroy(true, { children: true });
    } catch {
      /* ignore partial-init teardown errors */
    }
    throw err;
  }
  const canvas = app.canvas;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.imageRendering = "pixelated";
  canvas.style.touchAction = "manipulation";
  host.appendChild(canvas);
  return new OfficeSceneImpl(app, host, opts);
}

class OfficeSceneImpl implements OfficeScene {
  private readonly world = new Container();
  private readonly decor = new Container();
  private readonly screens = new Container();
  private readonly agentsLayer = new Container();
  private readonly overlay = new Container();
  private readonly leds = new Graphics();
  private readonly globe = new Graphics();
  private readonly confettiG = new Graphics();
  private readonly banner = new Container();
  private headerRight: Text | null = null;

  private agents = new Map<string, AgentView>();
  private props: VirtualOfficeProps | null = null;
  private decorSig = "";
  private prevCelebrate = false;
  private confetti: Confetti[] = [];
  private demoStatus = new Map<string, AgentStatus>();
  private demoTimer = 0;
  private hoverKey: string | null = null;
  private scale = 1;
  private textRes = 2;
  private labelScale = 1;
  private destroyed = false;
  private ro: ResizeObserver | null = null;
  private readonly tickFn: (t: Ticker) => void;

  constructor(
    private readonly app: Application,
    private readonly host: HTMLElement,
    private readonly opts: OfficeSceneOptions,
  ) {
    this.agentsLayer.sortableChildren = true;
    this.world.addChild(this.decor, this.leds, this.globe, this.screens, this.agentsLayer, this.overlay);
    this.overlay.addChild(this.confettiG, this.banner);
    app.stage.addChild(this.world);
    this.tickFn = (t) => this.tick(t);
    app.ticker.add(this.tickFn);
    this.resize();
    if (typeof ResizeObserver !== "undefined") {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(host);
    }
  }

  // ----- sizing ------------------------------------------------------------

  private resize(): void {
    if (this.destroyed) return;
    const w = Math.max(1, Math.floor(this.host.clientWidth));
    const h = Math.max(1, Math.round((w * WORLD_H) / WORLD_W));
    this.app.renderer.resize(w, h);
    this.scale = w / WORLD_W;
    this.world.scale.set(this.scale);
    // On narrow screens keep name labels legible by counter-scaling them a bit.
    const ls = Math.min(1.6, Math.max(1, 0.8 / this.scale));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const res = Math.min(6, Math.max(2, Math.ceil(dpr * this.scale * ls * 1.5)));
    const resChanged = res !== this.textRes;
    this.textRes = res;
    if (ls !== this.labelScale) {
      this.labelScale = ls;
      for (const a of this.agents.values()) a.label.scale.set(ls);
      this.decorSig = ""; // header/banner text sizes depend on it
      if (this.props) this.rebuildDecor(this.props);
    }
    if (resChanged) this.applyTextResolution(this.app.stage);
  }

  private applyTextResolution(node: Container): void {
    if (node instanceof Text) {
      if (node.resolution !== this.textRes) node.resolution = this.textRes;
      return;
    }
    for (const child of node.children) this.applyTextResolution(child);
  }

  private text(str: string, size: number, color: number, opts: { bold?: boolean; wrap?: number; align?: "left" | "center" | "right" } = {}): Text {
    const t = new Text({
      text: str,
      style: {
        fontFamily: FONT,
        fontSize: size,
        fill: color,
        fontWeight: opts.bold ? "700" : "500",
        align: opts.align ?? "left",
        wordWrap: opts.wrap !== undefined,
        wordWrapWidth: opts.wrap ?? 0,
        lineHeight: Math.round(size * 1.15),
      },
      resolution: this.textRes,
      textureStyle: { scaleMode: "linear" },
    });
    return t;
  }

  // ----- props -------------------------------------------------------------

  update(props: VirtualOfficeProps): void {
    if (this.destroyed) return;
    this.props = props;
    const level = clampLevel(props.officeLevel);

    // Department slot assignment (stable by input order).
    const deptCounts = new Map<DepartmentKey, number>();
    const seen = new Set<string>();
    props.agents.forEach((agent, i) => {
      seen.add(agent.key);
      let view = this.agents.get(agent.key);
      if (!view) {
        view = new AgentView(agent, this.textRes);
        view.label.scale.set(this.labelScale);
        const key = agent.key;
        view.root.on("pointertap", () => this.opts.onSelect(key));
        view.root.on("pointerover", () => {
          this.hoverKey = key;
          this.updateTooltip();
        });
        view.root.on("pointerout", () => {
          if (this.hoverKey === key) this.hoverKey = null;
          this.updateTooltip();
        });
        this.agents.set(agent.key, view);
        this.agentsLayer.addChild(view.root);
        this.screens.addChild(view.screen);
      }
      const dept = DEPARTMENT_ORDER.includes(agent.department) ? agent.department : "executive";
      const slot = deptCounts.get(dept) ?? 0;
      deptCounts.set(dept, slot + 1);
      view.seat = { dept, slot };
      view.loungeIndex = i;
      view.hasMonitor = level > 1 || slot === 0;
      view.setData(agent);
      view.setSelected(props.selectedKey === agent.key);
      if (!this.demoStatus.has(agent.key)) this.demoStatus.set(agent.key, agent.status);
    });
    for (const [key, view] of this.agents) {
      if (!seen.has(key)) {
        view.destroy();
        this.agents.delete(key);
        this.demoStatus.delete(key);
        if (this.hoverKey === key) this.hoverKey = null;
      }
    }

    const counts = DEPARTMENT_ORDER.map((d) => deptCounts.get(d) ?? 0).join(",");
    const sig = `${level}|${props.officeName}|${props.demoMode}|${counts}|${props.agents.length === 0}`;
    if (sig !== this.decorSig) {
      this.decorSig = sig;
      this.rebuildDecor(props);
    }
    this.updateHeaderStats(props);

    if (!props.demoMode) {
      // Reset simulation so it restarts from real data next time.
      for (const a of props.agents) this.demoStatus.set(a.key, a.status);
    }
    this.syncEffective(performance.now());

    const celebrate = !!props.celebrate;
    if (celebrate && !this.prevCelebrate) this.startCelebration();
    this.prevCelebrate = celebrate;
    this.updateTooltip();
  }

  private syncEffective(now: number): void {
    const props = this.props;
    if (!props) return;
    for (const view of this.agents.values()) {
      const real = view.data;
      const status = props.demoMode ? (this.demoStatus.get(real.key) ?? real.status) : real.status;
      const next: AgentRuntime = { status, paused: real.paused };
      if (next.status !== view.effective.status || !view.placed) view.statusSince = now;
      view.effective = next;
      const target = isWorkingStatus(status) ? seatPos(view.seat.dept, view.seat.slot) : loungePos(view.loungeIndex);
      if (!view.placed) {
        view.pos = { ...target };
        view.placed = true;
        view.target = target;
        view.path = [];
      } else if (!view.target || view.target.x !== target.x || view.target.y !== target.y) {
        view.target = target;
        // Manhattan-ish path: horizontal then vertical.
        view.path = [{ x: target.x, y: view.pos.y }, target];
      }
    }
  }

  private updateHeaderStats(props: VirtualOfficeProps): void {
    if (!this.headerRight) return;
    const working = props.agents.filter((a) => isWorkingStatus(a.status) && !a.paused).length;
    const attention = props.agents.filter(
      (a) => a.status === "WAITING_FOR_APPROVAL" || a.status === "FAILED" || a.status === "BLOCKED",
    ).length;
    const txt = props.demoMode
      ? `${props.agents.length} agents · simulated`
      : `${props.agents.length} agents · ${working} working${attention ? ` · ${attention} need attention` : ""}`;
    if (this.headerRight.text !== txt) this.headerRight.text = txt;
  }

  // ----- decor -------------------------------------------------------------

  private rebuildDecor(props: VirtualOfficeProps): void {
    const level = clampLevel(props.officeLevel);
    for (const child of this.decor.removeChildren()) child.destroy({ children: true });
    for (const child of this.banner.removeChildren()) child.destroy({ children: true });
    this.leds.clear();
    this.globe.clear();
    this.headerRight = null;

    const g = new Graphics();
    this.decor.addChild(g);

    // --- header -----------------------------------------------------------
    if (level >= 7) this.drawSkyline(g);
    else px(g, 0, 0, WORLD_W, 30, 0x0a111e);

    // --- floors -----------------------------------------------------------
    for (let ty = ROOMS_Y; ty < OFFICE_BOTTOM; ty += TILE) {
      for (let tx = 0; tx < WORLD_W; tx += TILE) {
        const checker = ((tx + ty) / TILE) % 2 === 0;
        let color = checker ? C.floorA : C.floorC;
        if (level === 1) color = checker ? 0x1a2236 : 0x172034;
        else if (ty >= LOUNGE_Y) color = checker ? C.floorB : 0x1a2843;
        px(g, tx, ty, TILE, TILE, color);
      }
    }
    if (level >= 2) {
      // subtle tile seams
      for (let tx = 0; tx < WORLD_W; tx += TILE) px(g, tx, ROOMS_Y, 1, OFFICE_BOTTOM - ROOMS_Y, 0x0d1524, 0.5);
      for (let ty = ROOMS_Y; ty < OFFICE_BOTTOM; ty += TILE) px(g, 0, ty, WORLD_W, 1, 0x0d1524, 0.5);
    }
    if (level >= 5) {
      // executive carpet
      const ex = roomOrigin("executive");
      px(g, ex.x + 4, ex.y + 26, ROOM_W - 8, ROOM_H - 30, C.carpetEdge);
      px(g, ex.x + 6, ex.y + 28, ROOM_W - 12, ROOM_H - 34, C.carpet);
      for (let yy = ex.y + 32; yy < ex.y + ROOM_H - 8; yy += 8) {
        for (let xx = ex.x + 10; xx < ex.x + ROOM_W - 8; xx += 8) px(g, xx, yy, 1, 1, C.carpetEdge);
      }
      if (level >= 7) g.rect(ex.x + 5, ex.y + 27, ROOM_W - 10, ROOM_H - 32).stroke({ width: 1, color: C.gold, alpha: 0.8 });
    }
    // lounge rug
    px(g, 24, LOUNGE_Y + 30, 368, 52, level >= 3 ? 0x1c2c4a : 0x1a2740);
    g.rect(24, LOUNGE_Y + 30, 368, 52).stroke({ width: 1, color: level >= 7 ? C.gold : C.wallLight, alpha: 0.6 });

    // --- rooms ------------------------------------------------------------
    DEPARTMENT_ORDER.forEach((dept, idx) => {
      const room = roomOrigin(dept);
      const count = Math.max(this.countFor(props, dept), level === 1 ? 1 : level === 2 ? 2 : 3);
      this.drawRoom(g, dept, idx, room, count, level);
    });

    this.drawWalls(g, level);
    this.drawLounge(g, level);
    this.drawRightWing(g, level);

    // --- header text --------------------------------------------------------
    if (level >= 7) px(g, 4, 3, 220, 25, 0x070b14, 0.8);
    const title = this.text(truncate(props.officeName || "Virtual Office", 32), 10, C.text, { bold: true });
    title.scale.set(this.labelScale);
    title.position.set(8, 3);
    const levelName = OFFICE_LEVEL_NAMES[level] ?? "";
    const sub = this.text(`Level ${level} · ${levelName}`, 8, level >= 7 ? C.gold : C.accent, { bold: true });
    sub.scale.set(this.labelScale);
    sub.position.set(8, Math.round(3 + 12 * this.labelScale));
    const right = this.text("", 8, C.muted, { align: "right" });
    right.anchor.set(1, 0);
    right.position.set(level >= 6 ? WORLD_W - 84 : WORLD_W - 8, 11);
    if (level >= 7) px(g, right.x - 190, 6, 196, 20, 0x070b14, 0.7);
    this.headerRight = right;
    this.decor.addChild(title, sub, right);
    if (level >= 6) this.drawFloorIndicator(g);

    // --- banner --------------------------------------------------------------
    const bannerG = new Graphics();
    this.banner.addChild(bannerG);
    if (props.demoMode) {
      px(bannerG, 0, OFFICE_BOTTOM + 1, WORLD_W, WORLD_H - OFFICE_BOTTOM - 1, C.warning);
      for (let x = 0; x < WORLD_W; x += 12) {
        px(bannerG, x, OFFICE_BOTTOM + 1, 6, 2, C.bg);
        px(bannerG, x + 6, WORLD_H - 2, 6, 2, C.bg);
      }
      const t = this.text("DEMONSTRATION MODE — simulated activity", 9, C.bg, { bold: true });
      t.anchor.set(0.5, 0.5);
      t.scale.set(this.labelScale);
      t.position.set(WORLD_W / 2, OFFICE_BOTTOM + 8);
      px(bannerG, WORLD_W / 2 - (t.width / 2) - 6, OFFICE_BOTTOM + 3, t.width + 12, 11, C.warning);
      this.banner.addChild(t);
    } else {
      const t = this.text("● LIVE · showing reported agent status only", 7, C.muted);
      t.anchor.set(0, 0.5);
      t.position.set(8, OFFICE_BOTTOM + 8);
      this.banner.addChild(t);
    }

    if (props.agents.length === 0) {
      const t = this.text("No agents reported yet", 9, C.muted);
      t.anchor.set(0.5, 0.5);
      t.position.set(208, LOUNGE_Y + 56);
      this.decor.addChild(t);
    }
  }

  private countFor(props: VirtualOfficeProps, dept: DepartmentKey): number {
    return props.agents.filter((a) => (DEPARTMENT_ORDER.includes(a.department) ? a.department : "executive") === dept).length;
  }

  private drawRoom(g: Graphics, dept: DepartmentKey, idx: number, room: Pt, desks: number, level: number): void {
    // room floor tint so zones read even without walls
    if (level === 1) {
      // tape outline zones
      for (let x = room.x + 4; x < room.x + ROOM_W - 4; x += 6) {
        px(g, x, room.y + 4, 3, 1, C.wallLight);
        px(g, x, room.y + ROOM_H - 5, 3, 1, C.wallLight);
      }
      for (let y = room.y + 4; y < room.y + ROOM_H - 4; y += 6) {
        px(g, room.x + 4, y, 1, 3, C.wallLight);
        px(g, room.x + ROOM_W - 5, y, 1, 3, C.wallLight);
      }
    } else if (level === 2) {
      g.rect(room.x + 3, room.y + 3, ROOM_W - 6, ROOM_H - 6).stroke({ width: 1, color: C.wall, alpha: 0.9 });
    }

    // name plaque
    const plaqueColor = level >= 3 ? 0x0c1422 : 0x000000;
    if (level >= 3) {
      px(g, room.x + 6, room.y + 5, ROOM_W - 12, 19, plaqueColor, 0.85);
      if (level >= 7) g.rect(room.x + 6, room.y + 5, ROOM_W - 12, 19).stroke({ width: 1, color: C.gold, alpha: 0.7 });
      else px(g, room.x + 6, room.y + 23, ROOM_W - 12, 1, C.accent, 0.5);
    }
    const label = this.text(DEPARTMENT_NAMES[dept], 7, level >= 3 ? C.text : C.muted, {
      bold: level >= 3,
      wrap: ROOM_W - 16,
      align: "center",
    });
    label.anchor.set(0.5, 0);
    label.position.set(room.x + ROOM_W / 2, room.y + 6);
    this.decor.addChild(label);

    // desks
    for (let i = 0; i < desks; i++) {
      const sx = slotX(room, i);
      const dy = room.y + 36;
      const seat = seatPos(dept, i);
      if (level === 1) {
        if (i === 0) {
          // cardboard box desk with laptop shared by the zone
          px(g, sx + 4, dy, 24, 12, C.box);
          px(g, sx + 4, dy + 8, 24, 4, C.boxDark);
          px(g, sx + 14, dy + 2, 4, 1, C.boxDark);
          px(g, sx + 9, dy - 7, 14, 9, 0x3a4252);
          px(g, sx + 10, dy - 8, 12, 8, 0x4a5366);
        }
        // floor cushion
        px(g, seat.x - 6, seat.y - 9, 12, 7, 0x3b3155);
        px(g, seat.x - 5, seat.y - 8, 10, 1, 0x50447a);
        continue;
      }
      // chair
      const chairColor = level >= 5 ? 0x2a2140 : 0x1f2a3f;
      px(g, seat.x - 6, seat.y - 12, 12, 9, chairColor);
      px(g, seat.x - 5, seat.y - 4, 10, 2, 0x161e2e);
      // desk
      px(g, sx, dy, 32, 12, C.deskTop);
      px(g, sx, dy + 9, 32, 3, C.deskSide);
      px(g, sx, dy, 32, 1, 0x4a6390);
      if (level >= 7) px(g, sx, dy + 11, 32, 1, C.gold, 0.8);
      // monitor
      px(g, sx + 9, dy - 9, 14, 10, C.bezel);
      px(g, sx + 10, dy - 8, 12, 7, C.screen);
      px(g, sx + 15, dy + 1, 2, 2, C.bezel);
      if (level >= 4) {
        // second monitor
        px(g, sx + 24, dy - 6, 7, 7, C.bezel);
        px(g, sx + 25, dy - 5, 5, 5, 0x102038);
      }
      // keyboard + mug
      px(g, sx + 10, dy + 4, 12, 3, 0x1b2638);
      px(g, sx + 3, dy + 3, 3, 3, (idx + i) % 2 ? C.secondary : C.warning, 0.8);
      if (level >= 5) {
        // desk lamp
        px(g, sx + 2, dy - 6, 2, 8, 0x3e4b63);
        px(g, sx + 1, dy - 7, 5, 2, C.warning, 0.9);
      }
    }

    if (level === 1) return;

    // plant bottom-right
    this.drawPlant(g, room.x + ROOM_W - 20, room.y + ROOM_H - 26);
    if (level >= 3) {
      // filing cabinet bottom-left
      px(g, room.x + 8, room.y + ROOM_H - 30, 12, 22, 0x2c3a52);
      px(g, room.x + 9, room.y + ROOM_H - 29, 10, 6, 0x34455f);
      px(g, room.x + 9, room.y + ROOM_H - 21, 10, 6, 0x34455f);
      px(g, room.x + 13, room.y + ROOM_H - 27, 2, 1, C.muted);
      px(g, room.x + 13, room.y + ROOM_H - 19, 2, 1, C.muted);
      this.drawDeptProp(g, dept, room, level);
    }
  }

  private drawPlant(g: Graphics, x: number, y: number): void {
    px(g, x + 3, y + 10, 8, 7, C.pot);
    px(g, x + 3, y + 10, 8, 1, 0xa56f4c);
    px(g, x + 4, y + 2, 6, 8, C.plantDark);
    px(g, x + 2, y + 4, 4, 5, C.plant);
    px(g, x + 8, y + 3, 4, 5, C.plant);
    px(g, x + 5, y, 3, 4, C.plant);
  }

  /** Small department-specific prop in the lower middle of the room. */
  private drawDeptProp(g: Graphics, dept: DepartmentKey, room: Pt, level: number): void {
    const x = room.x + 30;
    const y = room.y + 94;
    switch (dept) {
      case "executive":
        px(g, x, y + 4, 56, 16, level >= 5 ? 0x4a3524 : C.wood);
        px(g, x + 2, y + 6, 52, 12, level >= 5 ? 0x5a4130 : 0x7a5c3d);
        for (let i = 0; i < 4; i++) px(g, x + 6 + i * 13, y, 6, 3, 0x1f2a3f);
        break;
      case "campaign_intel":
        px(g, x + 4, y, 48, 22, 0x0f2a3a);
        g.rect(x + 4, y, 48, 22).stroke({ width: 1, color: C.secondary, alpha: 0.6 });
        px(g, x + 10, y + 6, 10, 6, 0x1f4a5a);
        px(g, x + 26, y + 10, 14, 7, 0x1f4a5a);
        px(g, x + 14, y + 8, 2, 2, C.error);
        px(g, x + 32, y + 12, 2, 2, C.warning);
        px(g, x + 44, y + 4, 2, 2, C.accent);
        break;
      case "finance":
        px(g, x + 4, y, 48, 22, 0x101a2a);
        g.rect(x + 4, y, 48, 22).stroke({ width: 1, color: C.wallLight });
        [6, 10, 8, 14, 12, 18].forEach((h, i) => px(g, x + 9 + i * 7, y + 20 - h, 4, h, i % 2 ? C.accent : C.secondary, 0.85));
        break;
      case "compliance":
        for (let i = 0; i < 3; i++) {
          px(g, x + 4 + i * 16, y, 13, 22, 0x2c3a52);
          px(g, x + 6 + i * 16, y + 3, 9, 1, C.muted);
          px(g, x + 6 + i * 16, y + 10, 9, 1, C.muted);
          px(g, x + 6 + i * 16, y + 17, 9, 1, C.muted);
        }
        px(g, x + 52, y + 2, 6, 8, C.accent, 0.7);
        break;
      case "research":
        px(g, x + 2, y - 2, 52, 24, C.wood);
        for (let s = 0; s < 3; s++) {
          px(g, x + 4, y + s * 8, 48, 6, 0x3d2c1c);
          for (let b = 0; b < 9; b++) {
            const colors = [C.secondary, C.error, C.accent, C.warning, 0xc084fc];
            px(g, x + 5 + b * 5, y + s * 8 + 1, 4, 5, colors[(b + s) % colors.length] ?? C.muted, 0.8);
          }
        }
        break;
      case "editing":
        px(g, x + 2, y, 52, 22, 0x0a0f1a);
        g.rect(x + 2, y, 52, 22).stroke({ width: 1, color: 0x3e4b63 });
        px(g, x + 6, y + 4, 44, 9, 0x1a2a44);
        px(g, x + 6, y + 15, 20, 2, C.secondary);
        px(g, x + 28, y + 15, 14, 2, 0xc084fc);
        px(g, x + 6, y + 18, 30, 2, C.accent);
        break;
      case "creative":
        // easel
        px(g, x + 12, y + 2, 2, 22, C.wood);
        px(g, x + 30, y + 2, 2, 22, C.wood);
        px(g, x + 8, y, 28, 16, 0xe9edf2);
        px(g, x + 10, y + 3, 8, 6, C.secondary);
        px(g, x + 18, y + 7, 10, 6, 0xf472b6);
        px(g, x + 24, y + 2, 8, 4, C.warning);
        // color palette
        px(g, x + 42, y + 14, 12, 8, 0x8a6a4a);
        px(g, x + 44, y + 16, 2, 2, C.error);
        px(g, x + 48, y + 16, 2, 2, C.accent);
        break;
      case "quality":
        px(g, x + 8, y, 36, 22, 0xe9edf2);
        for (let i = 0; i < 4; i++) {
          px(g, x + 11, y + 3 + i * 5, 3, 3, i < 3 ? C.accent : C.muted);
          px(g, x + 16, y + 4 + i * 5, 22, 1, 0x7a8599);
        }
        break;
      case "distribution":
        for (let i = 0; i < 3; i++) {
          px(g, x + 4 + i * 15, y + 8, 13, 13, C.box);
          px(g, x + 4 + i * 15, y + 13, 13, 2, C.boxDark);
        }
        px(g, x + 12, y - 2, 13, 10, C.box);
        px(g, x + 12, y + 2, 13, 2, C.boxDark);
        break;
      case "accounting":
        px(g, x + 14, y, 26, 22, 0x3a4252);
        px(g, x + 16, y + 2, 22, 18, 0x4a5366);
        g.circle(x + 27, y + 11, 5).fill(0x2c3340);
        px(g, x + 26, y + 6, 2, 10, C.muted);
        px(g, x + 44, y + 14, 10, 6, C.warning);
        px(g, x + 45, y + 10, 8, 4, 0xe0a91c);
        break;
    }
  }

  private drawWalls(g: Graphics, level: number): void {
    const outer = level >= 7 ? 0x2e3f58 : C.wall;
    // outer walls
    px(g, 0, ROOMS_Y - 2, WORLD_W, 4, outer);
    px(g, 0, OFFICE_BOTTOM - 2, WORLD_W, 3, outer);
    px(g, 0, ROOMS_Y - 2, 3, OFFICE_BOTTOM - ROOMS_Y + 3, outer);
    px(g, WORLD_W - 3, ROOMS_Y - 2, 3, OFFICE_BOTTOM - ROOMS_Y + 3, outer);
    if (level >= 7) {
      g.rect(1, ROOMS_Y - 1, WORLD_W - 2, OFFICE_BOTTOM - ROOMS_Y + 1).stroke({ width: 1, color: C.gold });
    }
    if (level < 3) {
      if (level === 2) {
        // low partitions between rows
        px(g, 0, LOUNGE_Y - 1, WORLD_W, 2, C.wall, 0.9);
      }
      return;
    }
    const glass = level >= 5;
    const wall = (x: number, y: number, w: number, h: number) => {
      if (glass) {
        px(g, x, y, w, h, C.secondary, 0.18);
        if (w > h) px(g, x, y + Math.floor(h / 2), w, 1, 0x9adcfb, 0.55);
        else px(g, x + Math.floor(w / 2), y, 1, h, 0x9adcfb, 0.55);
        if (level >= 7) {
          if (w > h) px(g, x, y, w, 1, C.gold, 0.6);
          else px(g, x, y, 1, h, C.gold, 0.6);
        }
      } else {
        px(g, x, y, w, h, C.wall);
        if (w > h) px(g, x, y, w, 1, C.wallLight);
        else px(g, x, y, 1, h, C.wallLight);
      }
    };
    // vertical walls between room columns
    for (let col = 1; col < 5; col++) wall(col * ROOM_W - 2, ROOMS_Y, 4, ROOM_H * 2);
    // horizontal walls with door gaps
    for (const wy of [ROOMS_Y + ROOM_H, LOUNGE_Y]) {
      for (let col = 0; col < 5; col++) {
        const x0 = col * ROOM_W;
        const doorL = x0 + 52;
        const doorR = x0 + 76;
        wall(x0 + (col === 0 ? 0 : 2), wy - 2, doorL - x0 - (col === 0 ? 0 : 2), 4);
        wall(doorR, wy - 2, x0 + ROOM_W - doorR - (col === 4 ? 0 : 2), 4);
        // door frame posts
        px(g, doorL - 1, wy - 3, 2, 6, level >= 7 ? C.gold : 0x3e5272);
        px(g, doorR - 1, wy - 3, 2, 6, level >= 7 ? C.gold : 0x3e5272);
      }
    }
    if (level >= 4) wall(LOUNGE_RIGHT - 2, LOUNGE_Y, 4, 40);
    if (level >= 4) wall(LOUNGE_RIGHT - 2, LOUNGE_Y + 64, 4, OFFICE_BOTTOM - LOUNGE_Y - 64);
  }

  private drawLounge(g: Graphics, level: number): void {
    const lbl = this.text(level === 1 ? "Lounge · Break Area (the bed counts)" : "Lounge · Break Area", 7, C.muted, { bold: true });
    lbl.position.set(8, LOUNGE_Y + 4);
    this.decor.addChild(lbl);
    // couches along the back wall
    const couch = level >= 5 ? 0x3b2f6b : level >= 3 ? 0x24507a : 0x4a3b5c;
    const couches = level === 1 ? [168] : level === 2 ? [120, 248] : [56, 184, 312];
    for (const cx of couches) {
      px(g, cx, LOUNGE_Y + 14, 52, 12, couch);
      px(g, cx, LOUNGE_Y + 12, 52, 4, new Color(couch).multiply(0xbbbbbb).toNumber());
      px(g, cx - 3, LOUNGE_Y + 14, 4, 12, new Color(couch).multiply(0x999999).toNumber());
      px(g, cx + 51, LOUNGE_Y + 14, 4, 12, new Color(couch).multiply(0x999999).toNumber());
      if (level >= 3) px(g, cx + 6, LOUNGE_Y + 16, 8, 6, C.accent, 0.5);
    }
    if (level >= 2) {
      // coffee table
      px(g, 186, LOUNGE_Y + 62, 44, 8, C.wood);
      px(g, 186, LOUNGE_Y + 68, 44, 2, 0x4e3925);
      px(g, 196, LOUNGE_Y + 63, 4, 3, C.text, 0.8);
    }
    this.drawPlant(g, 6, LOUNGE_Y + 70);
    if (level >= 3) this.drawPlant(g, 394, LOUNGE_Y + 70);
    if (level >= 6) {
      // globe stand (the globe itself animates)
      px(g, 393, LOUNGE_Y + 30, 2, 12, 0x3e4b63);
      px(g, 388, LOUNGE_Y + 42, 12, 3, 0x3e4b63);
    }
    if (level >= 5) {
      // arcade / TV wall
      px(g, 130, LOUNGE_Y + 5, 34, 6, 0x0a0f1a);
      px(g, 131, LOUNGE_Y + 6, 32, 4, 0x15325a);
    }
  }

  private drawRightWing(g: Graphics, level: number): void {
    const x0 = LOUNGE_RIGHT + 4;
    const y0 = LOUNGE_Y + 4;
    if (level === 1) {
      // bed + laptop + pizza box
      px(g, x0 + 120, y0 + 18, 80, 46, 0x5a4636);
      px(g, x0 + 122, y0 + 20, 76, 42, 0xdfe5ee);
      px(g, x0 + 124, y0 + 22, 18, 38, 0xf4f7fa);
      px(g, x0 + 144, y0 + 20, 54, 42, 0x2f6a8f);
      px(g, x0 + 144, y0 + 30, 54, 2, 0x245470);
      px(g, x0 + 40, y0 + 44, 18, 14, 0x3a4252);
      px(g, x0 + 42, y0 + 46, 14, 9, 0x0b1b2a);
      px(g, x0 + 70, y0 + 50, 20, 18, C.box);
      px(g, x0 + 72, y0 + 52, 16, 2, C.boxDark);
      const t = this.text("bedroom", 7, C.muted);
      t.position.set(x0 + 4, y0);
      this.decor.addChild(t);
      return;
    }
    if (level < 4) {
      // kitchenette
      const t = this.text("Kitchenette", 7, C.muted, { bold: true });
      t.position.set(x0 + 4, y0);
      this.decor.addChild(t);
      px(g, x0 + 20, y0 + 16, 120, 14, 0x2c3a52);
      px(g, x0 + 20, y0 + 16, 120, 2, 0x4a6390);
      px(g, x0 + 30, y0 + 8, 10, 10, 0x1b2638); // coffee machine
      px(g, x0 + 33, y0 + 11, 4, 3, C.error, 0.8);
      px(g, x0 + 60, y0 + 12, 8, 5, C.text, 0.8);
      px(g, x0 + 160, y0 + 8, 22, 40, 0xc9d1dc); // fridge
      px(g, x0 + 160, y0 + 24, 22, 1, 0x8796ac);
      px(g, x0 + 178, y0 + 14, 2, 6, 0x8796ac);
      px(g, x0 + 196, y0 + 30, 10, 22, 0x9adcfb, 0.7); // water cooler
      px(g, x0 + 196, y0 + 52, 10, 10, 0xc9d1dc);
      // tables
      px(g, x0 + 40, y0 + 50, 28, 16, C.wood);
      px(g, x0 + 90, y0 + 50, 28, 16, C.wood);
      return;
    }
    // server room
    px(g, x0 - 2, y0 - 2, WORLD_W - x0 - 1, OFFICE_BOTTOM - y0, 0x0b111c);
    for (let tx = x0; tx < WORLD_W - 4; tx += 8) px(g, tx, y0, 1, OFFICE_BOTTOM - y0 - 4, 0x101a2a);
    const t = this.text("Server Room", 7, C.secondary, { bold: true });
    t.position.set(x0 + 4, y0);
    this.decor.addChild(t);
    const racks = level >= 6 ? 8 : 6;
    for (let i = 0; i < racks; i++) {
      const rx = x0 + 10 + i * 26;
      px(g, rx, y0 + 16, 18, 56, 0x1b2332);
      px(g, rx + 1, y0 + 17, 16, 54, 0x111722);
      for (let u = 0; u < 9; u++) px(g, rx + 2, y0 + 19 + u * 6, 14, 4, 0x222c3d);
      if (level >= 7) px(g, rx, y0 + 16, 18, 1, C.gold, 0.8);
    }
    // cable tray
    px(g, x0 + 6, y0 + 76, WORLD_W - x0 - 14, 2, 0x26354a);
  }

  private drawSkyline(g: Graphics): void {
    px(g, 0, 0, WORLD_W, 30, 0x0b1530);
    px(g, 0, 0, WORLD_W, 10, 0x0a1128);
    for (let x = 0; x < WORLD_W; x += 7) if (hash(x, 3) > 0.85) px(g, x, Math.floor(hash(x, 9) * 8), 1, 1, C.text, 0.6);
    let x = 0;
    let i = 0;
    while (x < WORLD_W) {
      const w = 14 + Math.floor(hash(i, 1) * 22);
      const h = 8 + Math.floor(hash(i, 2) * 18);
      px(g, x, 30 - h, w - 2, h, 0x070d1c);
      for (let wy = 30 - h + 2; wy < 28; wy += 3) {
        for (let wx = x + 2; wx < x + w - 4; wx += 3) {
          if (hash(wx, wy) > 0.55) px(g, wx, wy, 1, 1, C.warning, 0.55);
        }
      }
      x += w;
      i++;
    }
    // window mullions + gold sill
    for (let mx = 0; mx < WORLD_W; mx += 80) px(g, mx, 0, 2, 30, 0x1a2338);
    px(g, 0, 28, WORLD_W, 2, C.gold, 0.9);
  }

  private drawFloorIndicator(g: Graphics): void {
    const x = WORLD_W - 62;
    px(g, x, 5, 22, 22, 0x0c1422);
    g.rect(x, 5, 22, 22).stroke({ width: 1, color: C.wallLight });
    for (let f = 0; f < 3; f++) px(g, x + 4, 8 + f * 6, 14, 4, f === 0 ? C.accent : 0x1d2b40);
    const t = this.text("FL", 6, C.muted);
    t.position.set(x - 12, 12);
    this.decor.addChild(t);
  }

  // ----- animation ---------------------------------------------------------

  private startCelebration(): void {
    const now = performance.now();
    const colors = [C.accent, C.secondary, C.warning, C.error, 0xc084fc, C.text];
    for (let i = 0; i < 140; i++) {
      this.confetti.push({
        x: WORLD_W / 2 + (Math.random() - 0.5) * 80,
        y: 120,
        vx: (Math.random() - 0.5) * 360,
        vy: -120 - Math.random() * 200,
        color: colors[i % colors.length] ?? C.accent,
        life: 2.2 + Math.random() * 1.2,
        w: Math.random() > 0.5 ? 3 : 2,
      });
    }
    for (const a of this.agents.values()) a.jumpStart = now + Math.random() * 120;
  }

  private tick(ticker: Ticker): void {
    if (this.destroyed || !this.props) return;
    const dt = Math.min(0.1, ticker.deltaMS / 1000);
    const now = performance.now();
    const props = this.props;
    const level = clampLevel(props.officeLevel);

    // demo simulation (only when demoMode is explicitly enabled)
    if (props.demoMode && this.agents.size > 0) {
      this.demoTimer += dt;
      if (this.demoTimer > 2.2) {
        this.demoTimer = 0;
        const keys = [...this.agents.keys()];
        const key = keys[Math.floor(Math.random() * keys.length)];
        if (key) {
          const s = DEMO_STATUSES[Math.floor(Math.random() * DEMO_STATUSES.length)] ?? "IDLE";
          this.demoStatus.set(key, s);
          this.syncEffective(now);
        }
      }
    }

    for (const a of this.agents.values()) {
      // movement
      let walking = false;
      let remaining = WALK_SPEED * dt;
      while (remaining > 0 && a.path.length > 0) {
        const wp = a.path[0]!;
        const dx = wp.x - a.pos.x;
        const dy = wp.y - a.pos.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= remaining) {
          a.pos = { x: wp.x, y: wp.y };
          remaining -= dist;
          a.path.shift();
        } else {
          a.pos = { x: a.pos.x + (dx / dist) * remaining, y: a.pos.y + (dy / dist) * remaining };
          remaining = 0;
          walking = true;
        }
      }
      const seated = !walking && a.path.length === 0 && isWorkingStatus(a.effective.status);

      let jump = 0;
      if (a.jumpStart >= 0 && now >= a.jumpStart) {
        const p = (now - a.jumpStart) / 550;
        if (p >= 1) a.jumpStart = -1;
        else jump = -Math.round(Math.sin(Math.PI * p) * 9);
      }

      a.root.position.set(Math.round(a.pos.x), Math.round(a.pos.y));
      a.root.zIndex = Math.round(a.pos.y);
      const step = Math.floor(now / 140) % 4;
      a.figure.y = jump + (walking && step % 2 === 1 ? -1 : 0);
      a.drawLegs(walking ? (step === 1 ? 1 : step === 3 ? 2 : 0) : 0);
      a.hands.y = seated && TYPING.has(a.effective.status) && !a.effective.paused && Math.floor(now / 110) % 2 === 0 ? -1 : 0;

      const dim = a.effective.paused || a.effective.status === "BLOCKED";
      a.figure.tint = dim ? C.grey : 0xffffff;
      a.figure.alpha = dim ? 0.75 : 1;

      a.drawBubble(now);
      a.bubble.y = jump + (Math.floor(now / 500) % 2 === 0 ? 0 : -1);
      a.drawScreen(now, seated);
    }

    // server LEDs
    if (level >= 4) {
      const g = this.leds.clear();
      const frame = Math.floor(now / 220);
      const x0 = LOUNGE_RIGHT + 4;
      const y0 = LOUNGE_Y + 4;
      const racks = level >= 6 ? 8 : 6;
      for (let i = 0; i < racks; i++) {
        const rx = x0 + 10 + i * 26;
        for (let u = 0; u < 9; u++) {
          const on = hash(frame + u * 7, i * 13 + u) > 0.35;
          px(g, rx + 3, y0 + 20 + u * 6, 1, 1, on ? C.accent : 0x163a2c);
          px(g, rx + 5, y0 + 20 + u * 6, 1, 1, hash(frame, i + u * 3) > 0.7 ? C.secondary : 0x13263a);
          if (hash(frame >> 2, i * 31 + u) > 0.97) px(g, rx + 13, y0 + 20 + u * 6, 1, 1, C.warning);
        }
      }
    }
    // spinning globe (cosmetic decor)
    if (level >= 6) {
      const g = this.globe.clear();
      const cx = 394;
      const cy = LOUNGE_Y + 24;
      g.circle(cx, cy, 8).fill(0x1d4ed8);
      const off = (now / 120) % 16;
      for (let k = -2; k < 3; k++) {
        const lx = Math.round(cx - 8 + ((off + k * 8) % 16 + 16) % 16);
        if (Math.abs(lx - cx) < 7) px(g, lx, cy - 5, 3, 4, C.accent, 0.9);
        if (Math.abs(lx + 3 - cx) < 6) px(g, lx + 3, cy + 1, 2, 3, C.accent, 0.8);
      }
      g.circle(cx, cy, 8).stroke({ width: 1, color: level >= 7 ? C.gold : C.muted });
    }

    // confetti
    const cg = this.confettiG.clear();
    if (this.confetti.length > 0) {
      for (const p of this.confetti) {
        p.vy += 260 * dt;
        p.vx *= 0.99;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life > 0 && p.y < WORLD_H) px(cg, p.x, p.y, p.w, 2, p.color, Math.min(1, p.life));
      }
      this.confetti = this.confetti.filter((p) => p.life > 0 && p.y < WORLD_H);
    }

    if (this.hoverKey) this.positionTooltip();
  }

  // ----- tooltip -----------------------------------------------------------

  private updateTooltip(): void {
    const el = this.opts.tooltip;
    if (!el) return;
    const view = this.hoverKey ? this.agents.get(this.hoverKey) : undefined;
    if (!view) {
      el.style.display = "none";
      return;
    }
    const d = view.data;
    const status = this.props?.demoMode ? `${STATUS_LABELS[view.effective.status]} (simulated)` : STATUS_LABELS[d.status];
    const task = d.currentTask ? d.currentTask : "No current task";
    el.textContent = "";
    const head = document.createElement("div");
    head.style.fontWeight = "700";
    head.style.color = "#F4F7FA";
    head.textContent = `${d.name} · ${d.role}`;
    const line = document.createElement("div");
    line.style.color = "#39F5AC";
    line.textContent = `${status}${d.paused ? " · paused" : ""} · L${d.level}`;
    const body = document.createElement("div");
    body.style.color = "#8796AC";
    body.textContent = task;
    el.append(head, line, body);
    el.style.display = "block";
    this.positionTooltip();
  }

  private positionTooltip(): void {
    const el = this.opts.tooltip;
    const view = this.hoverKey ? this.agents.get(this.hoverKey) : undefined;
    if (!el || !view) return;
    const p = view.root.getGlobalPosition();
    const top = p.y - 26 * this.scale;
    const maxX = this.host.clientWidth;
    el.style.left = `${Math.round(Math.min(Math.max(p.x, 90), Math.max(90, maxX - 90)))}px`;
    el.style.top = `${Math.round(top)}px`;
  }

  // ----- teardown ----------------------------------------------------------

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.ro?.disconnect();
    this.ro = null;
    this.app.ticker.remove(this.tickFn);
    if (this.opts.tooltip) this.opts.tooltip.style.display = "none";
    for (const a of this.agents.values()) a.destroy();
    this.agents.clear();
    this.app.destroy(true, { children: true });
  }
}
