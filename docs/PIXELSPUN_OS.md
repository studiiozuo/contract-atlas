# PixelSpun OS — design system & integration guide

PixelSpun OS is the visual and interaction framework for every PixelSpun dashboard: a dark, glass-and-titanium
executive operating system built on a modular Bento grid. It ships as a component library
(`src/components/os`), centralised tokens (`src/components/os/tokens.ts` + `src/app/globals.css`) and a shell
(`src/components/pw/shell.tsx`) that any route can wrap.

![Command Center, desktop](pixelspun-os/desktop-command-center.webp)

## 1. Principles

1. **Executive, not admin.** Large numerals, generous space, one accent, quiet chrome. Decoration never competes with data.
2. **Truth over polish.** Never render invented figures. A missing value shows an em dash (`—`), demo output carries a
   `SIMULATED` tag, projections carry `FORECAST`/`ESTIMATE`. Revenue means verified collected payments only.
3. **Glass with weight.** Surfaces are frosted glass over an ambient-lit background, with a titanium hairline, a metallic
   top edge and layered shadows. No neon glows, no gradients on text except the operator's name.
4. **Motion is feedback.** 200–350 ms, ease-out `cubic-bezier(.22,1,.36,1)`. Everything respects `prefers-reduced-motion`.
5. **Every feature on an iPhone.** Phones get a vertical card stack, a floating bottom bar and a "More" sheet listing every section.

## 2. Tokens

| Token | Value | Tailwind | Use |
|---|---|---|---|
| Primary background | `#0B0D10` | `bg-os-bg` | Page |
| Secondary background | `#14171C` | `bg-os-bg2` | Card base, rings around status dots |
| Glass panel | `#1C2028` | `bg-os-glass` | Glass fill (translucent via `.os-glass`) |
| Titanium border | `#414650` | `border-os-border` | Hairlines (used at ~55 % alpha) |
| Primary text | `#F5F5F7` | `text-os-text` | Headings, values |
| Secondary text | `#989BA5` | `text-os-text2` | Labels, metadata |
| Accent | `#A5B4FC` | `text-os-accent`, `bg-os-accent` | Selection, active nav, primary button |
| Success | `#68D5A0` | `text-os-success` | Collected revenue, healthy states |
| Warning | `#E5B567` | `text-os-warning` | Approvals waiting, demo labels |
| Danger | `#F28B82` | `text-os-danger` | Errors, emergency stop |
| Info | `#9DB8D9` | `text-os-info` | Links, secondary series |
| Ink | `#0B0D10` | `text-os-ink` | Text on light fills (accent/success/warning/danger) — white on these fails contrast |

**Radii:** cards 24 px · panels/tiles 20 px · controls 12 px · chips 8 px · pills full.
**Type:** Geist Variable (fallback Inter). Metric numerals use `.os-metric` (tabular, −0.035 em tracking, weight 500):
34 px tiles, 44 px hero, 24 px on phones. Labels use `.os-label` (11.5 px, +0.04 em, secondary text).
**Spacing:** 4-pt scale (4, 8, 12, 16, 20, 24, 32, 40). Grid gap 16 px (12 px on phones). Card padding 20 px (16 px on phones).
**Shadows:** `--os-shadow-card`, `--os-shadow-lift` (hover), `--os-shadow-float` (menus, palette, sheets).
**Motion:** `motion.fast` 0.2 s · `motion.base` 0.26 s · `motion.slow` 0.35 s · `ease` `[0.22, 1, 0.36, 1]`.
**Charts:** series 1 `#68D5A0`, series 2 `#A5B4FC`, series 3 `#9DB8D9`; grid `rgba(65,70,80,.45)`; one hue and no
legend for single-series charts.

Legacy `pw-*` utilities (`text-pw-muted`, `bg-pw-violet`, …) are aliases of these tokens so older pages inherit the
system. **New code uses `os-*`.** When you change a value, change it in both `tokens.ts` and the `@theme` block in
`globals.css`.

### Utility classes (globals.css)

| Class | What it is |
|---|---|
| `.os-glass` / `.os-glass-strong` | Glass surface (cards) / denser glass for floating layers |
| `.os-lift` | Hover depth: −2 px rise + lifted shadow (pointer devices only) |
| `.os-metric`, `.os-label`, `.os-hairline` | Numeral style, label style, gradient divider |
| `.os-bento` | The responsive Bento grid (see §4) |
| `.os-skel`, `.os-live-dot`, `.os-ambient`, `.os-safe-bottom` | Skeleton shimmer, pulsing live dot, ambient light, iPhone safe area |
| `.os-portal` | Type/colour scope for portalled layers (menus, dialogs) that render outside `.pw` |

## 3. Components (`@/components/os`)

| Component | Purpose | Key props |
|---|---|---|
| `GlassCard`, `CardHeader` | Base surface | `interactive`, `strong`, `padded`, `as` |
| `MetricCard` | KPI tile with animated counter | `label`, `value` (number or `null` → —), `format` (`usd`, `usd-compact`, `int`, `pct`, `decimal`), `tone`, `icon`, `sub`, `href`, `size` |
| `AnimatedNumber` | 350 ms count-up/tween, SR-friendly | `value`, `format` |
| `ExecutiveBriefing` | Time-aware greeting + briefing lines | `name`, `lines: BriefingLine[]`, `headline`, `source` (must say where lines came from) |
| `AgentStatusCard` | Agent with live state dot | `name`, `code`, `stateLabel`, `tone`, `avatar`, `task`, `live`, `compact` |
| `TimelineChart` | Stacked hourly/daily event timeline, 24h/7d/30d toggle | `events: {at, type}[]`, `height`, `initial` |
| `RevenueChart`, `HBars` | Area / horizontal bar charts on OS tokens | `data`, `series`, `height` |
| `ProgressTracker`, `StageTracker` | Progress rail; stepped stage rail | `value` 0–1, `label`, `detail`, `tone` / `stages`, `current` |
| `ActivityFeed` | Timeline list of events | `items: ActivityItem[]`, `limit`, `simTag`, `empty` |
| `BentoGrid` | Draggable, resizable, persistent widget grid | `widgets: BentoWidget[]`, `layoutKey`, `toolbarStart` |
| `ExpandablePanel` | Accessible detail dialog / phone sheet | `open`, `onClose`, `title`, `eyebrow` |
| `ContextMenu`, `useContextMenu` | Right-click / ⋯ menus with radio items | `items: MenuEntry[]` |
| `CommandPalette`, `useCommandHotkey` | ⌘K / Ctrl+K / `/` launcher | `open`, `onClose`, `onToggleSidebar` |
| `FloatingNavigation` (`SideRail`, `BottomBar`) | Collapsible rail ≥1024 px; floating bar + More sheet below | `path`, `collapsed`, `onToggle` |
| `NotificationCenter` | Bell + slide-over (bottom sheet on phones), optimistic read | — (reads `useLive()`) |
| `Toaster`, `toast()` | Action confirmations and errors | `toast(text, "success" \| "error")` |
| `Skeleton`, `BentoSkeleton` | Loading states shaped like the grid | — |
| `haptic()` | Vibration feedback where supported (Android); no-op elsewhere | `"light" \| "medium" \| "success" \| "warning"` |
| `NAV`, `isActive` | Navigation registry shared by rail, bar and palette | — |

## 4. Bento grid

```tsx
import { BentoGrid, type BentoWidget, MetricCard } from "@/components/os";

const widgets: BentoWidget[] = [
  { id: "revenue", title: "Collected revenue", eyebrow: "Last 30 days", span: 8, rows: 3, minSpan: 6,
    children: <RevenueChart … />, expanded: <RevenueChart … height={420} /> },
  { id: "m-week", title: "This week", span: 3, bare: true,
    children: <MetricCard label="This week" value={k.week} format="usd" tone="success" /> },
];
<BentoGrid layoutKey="my-dashboard:v1" widgets={widgets} />
```

- **Columns:** 12 at ≥1200 px, 6 at 768–1199 px (`span/2`), 2 on phones (tiles with `span ≤ 3` pair up; everything else is full width).
- **Rows:** `rows` units of ≥112 px; content can grow a row.
- **Reorder:** drag a card's grip (mouse; long-press 200 ms on touch in *Customize* mode); drop target is the card under the pointer.
  Keyboard: focus a grip, arrow keys move earlier/later, Home/End to the ends; moves are announced via `aria-live`.
- **Resize:** drag the bottom-right handle (snaps to columns/rows), arrow keys on the focused handle, or the ⋯ menu (Small 3 · Medium 4 · Half 6 · Large 8 · Full 12; Compact → Extra tall).
- **Expand:** the ⤢ button or menu opens `expanded ?? children` in an `ExpandablePanel`.
- **Persistence:** `localStorage["pixelspun-os:layout:<layoutKey>"]` stores order and sizes; unknown ids are dropped and new widgets appended, so adding widgets never breaks saved layouts. Bump the key's version suffix when you restructure a dashboard. *Reset layout* restores defaults.
- Server components build the widget nodes (data stays on the server); `BentoGrid` is the only client boundary.

## 5. Shell

`WorkforceShell` provides the ambient background, `FloatingNavigation`, the floating command bar (search → palette,
DEMO/LIVE, mode, realtime status + queue depth, emergency stop, notifications), the demo-environment notice,
`CommandPalette`, `Toaster`, celebrations and a skip link. Shortcuts: **⌘K / Ctrl+K** or **/** palette, **⌘B / Ctrl+B** sidebar.
Sidebar collapse persists in `localStorage["pixelspun-os:sidebar-collapsed"]`.

Page transitions live in `src/app/workforce/template.tsx` (260 ms fade/rise); `loading.tsx` shows `BentoSkeleton`.

## 6. Building a new dashboard on PixelSpun OS

1. Create the route under a layout that renders `<WorkforceShell>` (or copy `src/app/workforce/layout.tsx`, which also imports Geist).
2. Add the route to `NAV` in `src/components/os/nav.ts` (icon from `lucide-react`, a `group`, optional `keywords` for the palette). It then appears in the rail, the More sheet and the palette.
3. In the page (a server component), load data, compute figures, and pass `BentoWidget[]` to `<BentoGrid layoutKey="<route>:v1">`.
4. Use `MetricCard` for KPIs, `GlassCard`/legacy `Panel` for content, `RevenueChart`/`TimelineChart` for charts.
5. Writes go through your API route; call it via `act()` (`src/components/pw/act.tsx`) and report with `toast()`.
6. Run `npm run typecheck && npm test && npm run test:e2e` and check 1440, 1280, iPad and iPhone widths.

## 7. Integration notes

- **Data:** all figures come from `src/lib/pw/views.ts` over the env-isolated store (local JSON or Supabase). The redesign changed no API route, schema, engine or agent code.
- **Realtime:** `LiveProvider` (SSE `/api/workforce/stream`, polling fallback) drives the nav badge, notifications, status chip, palette agent list and emergency-stop state.
- **Briefing:** lines are computed deterministically on the server from workspace data, and the card says so (`source`). To use a model-written briefing later, generate it server-side from the same figures and set `source` to name the model; keep the deterministic lines as the fallback.
- **Greeting name:** optional `PW_OPERATOR_NAME` environment variable.
- **Stack choices:** the project's backend is Next.js route handlers with a TypeScript engine, so no FastAPI service was added. shadcn/ui is followed as a pattern (owned, unstyled-first primitives) rather than as a dependency. Three.js remains in use only for the existing optional 3D HQ view. The only new dependency is `@fontsource-variable/geist` (OFL-1.1).
