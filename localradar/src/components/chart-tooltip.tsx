"use client";
/** Shared Recharts tooltip in the app's text tokens. */
export function ChartTooltip({ active, payload, label, format }: { active?: boolean; payload?: { value: number; name?: string }[]; label?: string; format: (v: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-panel px-2.5 py-1.5 text-[12px] shadow-xl">
      <div className="text-muted">{label}</div>
      <div className="tabular font-semibold text-fg">{format(payload[0].value)}</div>
    </div>
  );
}
