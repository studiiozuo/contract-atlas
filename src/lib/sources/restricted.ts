// Intake screen: keep classified / weapons / export-controlled material out of automated AI processing.
// Conservative keyword + PSC screen. A match marks the record restricted; it is still listed so the founder
// can review it manually on the official source, but no agent sends its content to an AI model.
const PATTERNS: [RegExp, string][] = [
  [/\b(classified|secret|top secret|ts\/sci|sci)\b/i, "classified or clearance-gated work"],
  [/\b(itar|export[- ]controlled|cui|controlled unclassified|noforn|distribution [b-f]\b)/i, "export-controlled or CUI technical data"],
  [/\b(weapon|munition|ammunition|missile|warhead|ordnance|explosive|firearm|lethal)\b/i, "weapons or munitions"],
  [/\b(nuclear|radiological)\b/i, "nuclear/radiological"],
];
// Federal Supply Group 10–14 (weapons, nuclear ordnance, fire control, ammunition & explosives, guided missiles)
const RESTRICTED_PSC = /^(10|11|12|13|14)\d{2}$/;

export function screenRestricted(text: string, psc?: string): { restricted: boolean; reason?: string } {
  for (const [re, reason] of PATTERNS) if (re.test(text)) return { restricted: true, reason };
  const code = psc ?? text.match(/\b(\d{4})\b/)?.[1];
  if (code && RESTRICTED_PSC.test(code)) return { restricted: true, reason: "restricted product service code (FSG 10–14)" };
  return { restricted: false };
}
