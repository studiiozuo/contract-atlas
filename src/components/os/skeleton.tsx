// Skeleton loading states that mirror the Bento layout so content does not jump when it arrives.
import { cx } from "@/components/pw/ui";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("os-skel", className)} />;
}

export function BentoSkeleton() {
  const spans = [3, 3, 3, 3, 8, 4, 6, 6, 12];
  return (
    <div role="status" aria-label="Loading dashboard" className="space-y-6">
      <div className="space-y-2"><Skeleton className="h-3 w-40" /><Skeleton className="h-8 w-80 max-w-full" /></div>
      <div className="os-bento">
        {spans.map((s, i) => (
          <div key={i} data-widget style={{ ["--span" as string]: s, ["--span-md" as string]: s >= 6 ? 6 : 3, ["--rows" as string]: i > 3 ? 2 : 1 }} className="os-glass rounded-[24px] p-5">
            <Skeleton className="h-3 w-24" /><Skeleton className="mt-4 h-8 w-32" /><Skeleton className="mt-3 h-3 w-3/4" />
          </div>
        ))}
      </div>
    </div>
  );
}
