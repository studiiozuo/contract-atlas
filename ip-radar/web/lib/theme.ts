// Validated dark-mode categorical palette (scripts/validate_palette.js on surface #15181c: all checks pass).
// Assigned in fixed order, never cycled. A 9th+ series folds into "Other".
export const CATEGORICAL = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
export const OTHER = "#6f757c";

// Reserved status colours: always shipped with an icon/shape + label, never colour alone.
export const STATUS = {
  GREEN: { color: "#0aac23", label: "Public domain (researched)", short: "Clear" },
  YELLOW: { color: "#fbb315", label: "Needs review", short: "Review" },
  RED: { color: "#dc3c3d", label: "Restricted", short: "Restricted" },
  GREY: { color: "#9c9c9c", label: "Insufficient data", short: "Unknown" },
} as const;
export type Status = keyof typeof STATUS;

export const CHROME = { grid: "#303030", axis: "#474747", ink: "#efefef", ink2: "#9c9c9c", surface: "#15181c" };

export const SEQUENTIAL_GREEN = ["#0b3d22", "#11663a", "#1a8f52", "#2fbf6c", "#5fe091"];

/** Stable colour per category name: by position in the category list (fixed order), folded to OTHER past 8. */
export function categoryColor(name: string, all: string[]): string {
  const i = all.indexOf(name);
  return i >= 0 && i < CATEGORICAL.length ? CATEGORICAL[i] : OTHER;
}
