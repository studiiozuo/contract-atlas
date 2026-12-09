import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70 disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-radar text-[#04120a] hover:brightness-110 shadow-[0_0_0_1px_rgb(34_197_94/0.4),0_6px_20px_-8px_rgb(34_197_94/0.6)]",
        secondary: "bg-panel-2 text-fg border border-line hover:bg-bg-2",
        outline: "border border-line bg-transparent hover:bg-panel-2",
        ghost: "hover:bg-panel-2 text-fg",
        danger: "bg-danger/15 text-danger border border-danger/30 hover:bg-danger/25",
        blue: "bg-blue/15 text-blue border border-blue/30 hover:bg-blue/25",
        amber: "bg-amber/15 text-amber border border-amber/30 hover:bg-amber/25",
      },
      size: {
        default: "h-8 px-3",
        sm: "h-7 px-2.5 text-xs",
        lg: "h-10 px-4 text-sm",
        icon: "h-8 w-8",
        "icon-sm": "h-7 w-7 [&_svg]:size-3.5",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}
