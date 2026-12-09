"use client";
import * as React from "react";
import { Tooltip as P } from "radix-ui";

export const TooltipProvider = P.Provider;

export function Tip({ content, children, side = "bottom" }: { content: React.ReactNode; children: React.ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <P.Root delayDuration={250}>
      <P.Trigger asChild>{children}</P.Trigger>
      <P.Portal>
        <P.Content side={side} sideOffset={6} className="z-[80] max-w-64 rounded-md border border-line bg-panel px-2 py-1 text-xs text-fg shadow-lg animate-in fade-in-0 zoom-in-95">
          {content}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
