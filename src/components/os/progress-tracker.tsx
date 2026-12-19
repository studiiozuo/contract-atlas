// ProgressTracker — a labelled progress rail (single) or a stepped stage tracker (steps).
import { cx } from "@/components/pw/ui";

const FILL = { accent: "from-os-accent/70 to-os-accent", success: "from-os-success/70 to-os-success", warning: "from-os-warning/70 to-os-warning", danger: "from-os-danger/70 to-os-danger" };

export function ProgressTracker({ value, label, detail, tone = "accent", className }: { value: number; label?: string; detail?: string; tone?: keyof typeof FILL; className?: string }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <div className={className}>
      {(label || detail) && (
        <div className="mb-2 flex items-baseline justify-between gap-2 text-[12.5px]">
          <span className="truncate text-os-text2">{label}</span>
          {detail && <span className="shrink-0 tabular-nums text-os-text">{detail}</span>}
        </div>
      )}
      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label={label}>
        <div className={cx("h-full rounded-full bg-gradient-to-r transition-[width] duration-300 ease-out", FILL[tone])} style={{ width: `${v * 100}%` }} />
      </div>
    </div>
  );
}

export function StageTracker({ stages, current }: { stages: string[]; current: number }) {
  return (
    <ol className="flex items-center gap-1" aria-label="Stages">
      {stages.map((s, i) => (
        <li key={s} title={s} aria-current={i === current ? "step" : undefined} className={cx("h-1.5 flex-1 rounded-full", i < current ? "bg-os-success/80" : i === current ? "bg-os-accent" : "bg-white/[0.07]")}>
          <span className="sr-only">{s}{i < current ? " (done)" : i === current ? " (current)" : ""}</span>
        </li>
      ))}
    </ol>
  );
}
