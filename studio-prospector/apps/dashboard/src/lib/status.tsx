import {
  Ban, CheckCheck, CheckCircle2, CircleDashed, CircleDot, Loader2, MailX, MessageSquareReply, PencilLine,
  Search, Send, Sparkles, Trophy, XCircle, type LucideIcon,
} from "lucide-react";
import type { CompanyStatus, MessageStatus, RunStatus } from "@sp/db";
import { cn } from "@/lib/utils";

type Look = { label: string; icon: LucideIcon; className: string; spin?: boolean };

// Status colour is never the only cue: every badge carries an icon and a label.
const NEUTRAL = "border-border bg-muted text-muted-foreground";
const INK = "border-foreground/20 bg-foreground/5 text-foreground";
const SIGNAL = "border-signal/40 bg-signal-soft text-foreground";
const GOOD = "border-good/40 bg-good/10 text-foreground";
const SERIOUS = "border-serious/50 bg-serious/10 text-foreground";
const CRITICAL = "border-critical/40 bg-critical/10 text-foreground";

export const COMPANY_LOOK: Record<CompanyStatus, Look & { hint: string }> = {
  new: { label: "New", icon: CircleDashed, className: NEUTRAL, hint: "Found, not researched yet" },
  researched: { label: "Researched", icon: Search, className: NEUTRAL, hint: "Website read, not scored yet" },
  qualified: { label: "Qualified", icon: Sparkles, className: SIGNAL, hint: "Scored at or above the threshold" },
  contacted: { label: "Contacted", icon: Send, className: INK, hint: "First email sent" },
  replied: { label: "Replied", icon: MessageSquareReply, className: GOOD, hint: "They wrote back" },
  won: { label: "Won", icon: Trophy, className: GOOD, hint: "Became a client" },
  lost: { label: "Lost", icon: XCircle, className: SERIOUS, hint: "Said no or went quiet" },
  disqualified: { label: "Disqualified", icon: Ban, className: CRITICAL, hint: "Below the score threshold or excluded" },
};

export const MESSAGE_LOOK: Record<MessageStatus, Look> = {
  draft: { label: "Draft", icon: PencilLine, className: NEUTRAL },
  approved: { label: "Approved", icon: CheckCircle2, className: SIGNAL },
  rejected: { label: "Rejected", icon: XCircle, className: NEUTRAL },
  sent: { label: "Sent", icon: Send, className: INK },
  bounced: { label: "Bounced", icon: MailX, className: CRITICAL },
  replied: { label: "Replied", icon: MessageSquareReply, className: GOOD },
};

export const RUN_LOOK: Record<RunStatus | "stale", Look> = {
  running: { label: "Running", icon: Loader2, className: SIGNAL, spin: true },
  succeeded: { label: "Succeeded", icon: CheckCheck, className: GOOD },
  failed: { label: "Failed", icon: XCircle, className: CRITICAL },
  cancelled: { label: "Cancelled", icon: CircleDot, className: NEUTRAL },
  stale: { label: "Stale", icon: CircleDot, className: SERIOUS },
};

export function StatusPill({ look, className }: { look: Look; className?: string }) {
  const Icon = look.icon;
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2 text-xs font-medium whitespace-nowrap",
        look.className,
        className,
      )}
    >
      <Icon aria-hidden className={cn("size-3.5", look.spin && "animate-spin")} />
      {look.label}
    </span>
  );
}

export const CompanyStatusBadge = ({ status }: { status: CompanyStatus }) => <StatusPill look={COMPANY_LOOK[status]} />;
export const MessageStatusBadge = ({ status }: { status: MessageStatus }) => <StatusPill look={MESSAGE_LOOK[status]} />;
export const RunStatusBadge = ({ status }: { status: RunStatus | "stale" }) => <StatusPill look={RUN_LOOK[status]} />;
