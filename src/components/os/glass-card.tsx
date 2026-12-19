// GlassCard — the base surface of PixelSpun OS: frosted glass, titanium hairline, metallic top edge, layered shadow.
import type { ElementType, ReactNode } from "react";
import { cx } from "@/components/pw/ui";

export interface GlassCardProps {
  children: ReactNode;
  className?: string;
  /** Lift on hover (desktop pointer only). */
  interactive?: boolean;
  /** Stronger, more opaque glass for floating layers (menus, palettes, sheets). */
  strong?: boolean;
  as?: ElementType;
  padded?: boolean;
  id?: string;
}

export function GlassCard({ children, className, interactive, strong, as: Tag = "section", padded = true, id }: GlassCardProps) {
  return (
    <Tag id={id} className={cx(strong ? "os-glass-strong" : "os-glass", "rounded-[24px]", interactive && "os-lift", padded && "p-5", className)}>
      {children}
    </Tag>
  );
}

export function CardHeader({ title, eyebrow, action, className }: { title: ReactNode; eyebrow?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <header className={cx("flex items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="os-label">{eyebrow}</div>}
        <h2 className="truncate text-[14.5px] font-medium tracking-[-0.01em] text-os-text">{title}</h2>
      </div>
      {action && <div className="flex shrink-0 items-center gap-1">{action}</div>}
    </header>
  );
}
