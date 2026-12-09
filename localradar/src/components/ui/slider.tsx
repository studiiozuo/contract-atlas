"use client";
import * as React from "react";
import { Slider as P } from "radix-ui";
import { cn } from "@/lib/utils";

export function Slider({ className, ...props }: React.ComponentProps<typeof P.Root>) {
  return (
    <P.Root className={cn("relative flex h-5 w-full touch-none select-none items-center", className)} {...props}>
      <P.Track className="relative h-1.5 grow overflow-hidden rounded-full bg-bg-2">
        <P.Range className="absolute h-full rounded-full bg-gradient-to-r from-radar/60 to-radar" />
      </P.Track>
      {(props.value ?? props.defaultValue ?? [0]).map((_, i) => (
        <P.Thumb
          key={i}
          className="block size-4 rounded-full border-2 border-radar bg-panel shadow transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-radar/30"
          aria-label={props["aria-label"]}
        />
      ))}
    </P.Root>
  );
}
