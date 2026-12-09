"use client";
import * as React from "react";
import { DropdownMenu as P } from "radix-ui";
import { cn } from "@/lib/utils";

export const Dropdown = P.Root;
export const DropdownTrigger = P.Trigger;
export function DropdownContent({ className, align = "end", ...props }: React.ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Content align={align} sideOffset={6} className={cn("z-[70] min-w-48 rounded-xl border border-line bg-panel p-1 shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0", className)} {...props} />
    </P.Portal>
  );
}
export function DropdownItem({ className, ...props }: React.ComponentProps<typeof P.Item>) {
  return <P.Item className={cn("flex cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1.5 text-[13px] outline-none data-[highlighted]:bg-panel-2 [&_svg]:size-4 [&_svg]:text-muted", className)} {...props} />;
}
export function DropdownLabel({ className, ...props }: React.ComponentProps<typeof P.Label>) {
  return <P.Label className={cn("px-2 py-1 text-[11px] text-muted", className)} {...props} />;
}
export const DropdownSeparator = (props: React.ComponentProps<typeof P.Separator>) => <P.Separator className="my-1 h-px bg-line" {...props} />;
