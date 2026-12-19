// Haptic feedback on devices that support the Vibration API (Android Chrome). A silent no-op elsewhere (iOS Safari, desktop).
export type HapticStyle = "light" | "medium" | "success" | "warning";
const PATTERN: Record<HapticStyle, number | number[]> = { light: 8, medium: 14, success: [10, 40, 10], warning: [20, 60, 20] };

export function haptic(style: HapticStyle = "light") {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  try { navigator.vibrate(PATTERN[style]); } catch { /* unsupported */ }
}
