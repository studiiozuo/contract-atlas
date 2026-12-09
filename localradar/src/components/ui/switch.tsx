"use client";
import * as React from "react";
import { Switch as P } from "radix-ui";
import { cn } from "@/lib/utils";

export function Switch({ className, ...props }: React.ComponentProps<typeof P.Root>) {
  return (
    <P.Root
      className={cn(
        "peer inline-flex h-[18px] w-8 shrink-0 cursor-pointer items-center rounded-full border border-line bg-bg-2 transition-colors data-[state=checked]:border-radar/60 data-[state=checked]:bg-radar/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
        className,
      )}
      {...props}
    >
      <P.Thumb className="pointer-events-none block size-3.5 translate-x-0.5 rounded-full bg-fg shadow transition-transform data-[state=checked]:translate-x-[15px] data-[state=checked]:bg-white" />
    </P.Root>
  );
}
