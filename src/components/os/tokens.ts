// PixelSpun OS — design tokens (single source of truth for TypeScript consumers).
// CSS custom properties with the same values live in src/app/globals.css under `.os` / `@theme`.
// Change a value here AND in globals.css; docs/PIXELSPUN_OS.md documents both.

export const color = {
  bg: "#0B0D10", // primary background
  bg2: "#14171C", // secondary background / card base
  glass: "#1C2028", // glass panel fill (used translucent)
  border: "#414650", // titanium border (used translucent)
  text: "#F5F5F7", // primary text
  text2: "#989BA5", // secondary text
  accent: "#A5B4FC", // accent (periwinkle)
  accentHi: "#C7D2FE",
  success: "#68D5A0",
  warning: "#E5B567",
  danger: "#F28B82",
  info: "#9DB8D9", // steel blue — secondary accent, links
  ink: "#0B0D10", // text on light fills (accent / success / warning / danger)
} as const;

/** Chart palette, validated on the #14171C card surface: series 1 success, series 2 accent. */
export const chart = {
  series: [color.success, color.accent, color.info] as const,
  grid: "rgba(65,70,80,0.45)",
  axis: color.text2,
  tooltipBg: "rgba(20,23,28,0.92)",
  tooltipBorder: "rgba(65,70,80,0.7)",
} as const;

export const radius = { card: 24, panel: 20, control: 12, chip: 8, pill: 999 } as const;

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40 } as const;

export const font = {
  sans: '"Geist Variable", Geist, "Inter Variable", Inter, ui-sans-serif, system-ui, sans-serif',
  mono: 'ui-monospace, "SF Mono", Menlo, monospace',
  /** Type scale (px): display numerals are large and tight; labels small and tracked. */
  size: { micro: 11, label: 12, body: 14, title: 16, h1: 30, metric: 34, hero: 44 },
} as const;

export const shadow = {
  card: "0 1px 0 0 rgba(255,255,255,0.04) inset, 0 1px 2px rgba(0,0,0,0.4), 0 8px 24px -8px rgba(0,0,0,0.55), 0 24px 48px -24px rgba(0,0,0,0.6)",
  lifted: "0 1px 0 0 rgba(255,255,255,0.06) inset, 0 2px 4px rgba(0,0,0,0.4), 0 16px 40px -12px rgba(0,0,0,0.7), 0 32px 64px -32px rgba(0,0,0,0.7)",
  float: "0 1px 0 0 rgba(255,255,255,0.06) inset, 0 12px 40px -8px rgba(0,0,0,0.75)",
} as const;

/** Motion: every interface animation is 200–350 ms. */
export const motion = {
  fast: 0.2,
  base: 0.26,
  slow: 0.35,
  ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
  spring: { type: "spring", stiffness: 420, damping: 36, mass: 0.8 } as const,
} as const;

/** Bento grid: 12 columns on desktop, 6 on tablet, 1 on phones. */
export const grid = { columns: 12, tabletColumns: 6, rowUnit: 112, gap: 16, tabletBreak: 768, desktopBreak: 1200 } as const;
