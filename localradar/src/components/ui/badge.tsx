import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-md border px-1.5 py-px text-[10.5px] font-medium leading-4 whitespace-nowrap [&_svg]:size-3", {
  variants: {
    variant: {
      default: "border-line bg-panel-2 text-muted",
      green: "border-radar/30 bg-radar/10 text-radar",
      blue: "border-blue/30 bg-blue/10 text-blue",
      amber: "border-amber/30 bg-amber/10 text-amber",
      purple: "border-purple/30 bg-purple/10 text-purple",
      red: "border-danger/30 bg-danger/10 text-danger",
      demo: "border-amber/50 bg-amber/15 text-amber font-semibold tracking-wide",
    },
  },
  defaultVariants: { variant: "default" },
});

export function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
