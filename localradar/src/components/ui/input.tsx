import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-8 w-full rounded-lg border border-line bg-panel-2 px-2.5 text-[13px] text-fg placeholder:text-muted/80 outline-none transition focus:border-blue/60 focus:ring-2 focus:ring-blue/20",
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "w-full rounded-lg border border-line bg-panel-2 px-2.5 py-2 text-[13px] text-fg placeholder:text-muted/80 outline-none transition focus:border-blue/60 focus:ring-2 focus:ring-blue/20",
        className,
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("text-[11px] font-medium uppercase tracking-wider text-muted", className)} {...props} />;
}

export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn("h-8 w-full rounded-lg border border-line bg-panel-2 px-2 text-[13px] text-fg outline-none focus:border-blue/60 focus:ring-2 focus:ring-blue/20", className)}
      {...props}
    />
  );
}
