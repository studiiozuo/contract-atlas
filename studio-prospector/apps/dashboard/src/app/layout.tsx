import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { prisma } from "@sp/db";
import { Nav } from "@/components/nav";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Studio Prospector", template: "%s · Studio Prospector" } };
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [drafts, settings] = await Promise.all([
    prisma.message.count({ where: { status: "draft" } }),
    prisma.settings.findUnique({ where: { id: "default" }, select: { studioName: true } }),
  ]);
  return (
    <html lang="en" className={cn(GeistSans.variable, GeistMono.variable)}>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <TooltipProvider delayDuration={200}>
          <div className="md:grid md:min-h-screen md:grid-cols-[13.5rem_1fr]">
            <aside className="border-b border-sidebar-border bg-sidebar px-3 py-3 md:sticky md:top-0 md:h-screen md:border-r md:border-b-0 md:py-5">
              <div className="mb-3 flex items-center gap-2 px-2.5 md:mb-6">
                <span aria-hidden className="size-2.5 rounded-full bg-signal" />
                <div className="leading-tight">
                  <div className="text-sm font-semibold tracking-tight">Studio Prospector</div>
                  <div className="text-xs text-muted-foreground">{settings?.studioName ?? "Not set up"}</div>
                </div>
              </div>
              <Nav drafts={drafts} />
              <p className="mt-6 hidden px-2.5 text-[11px] leading-relaxed text-muted-foreground md:block">
                Local tool, no login. Nothing is sent without your approval.
              </p>
            </aside>
            <main className="min-w-0 px-4 py-6 md:px-8 md:py-8">{children}</main>
          </div>
          <Toaster richColors={false} position="bottom-right" />
        </TooltipProvider>
      </body>
    </html>
  );
}
