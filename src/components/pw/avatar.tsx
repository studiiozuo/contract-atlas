// Deterministic SVG agent avatar: department color suit, seeded hair/skin/visor, animated by real state.
import type { AgentState } from "@/lib/pw/types";

const SKIN = ["#f1c7a5", "#d9a37c", "#b07850", "#8a5a3b", "#5f3d29", "#e8b896"];
const HAIR = ["#1d1b2b", "#3a2a1f", "#7b4a2a", "#c9a14a", "#d1d5db", "#6d28d9", "#0e7490"];
const ANIM: Partial<Record<AgentState, string>> = {
  researching: "pw-type 0.6s ease-in-out infinite",
  designing: "pw-type 0.8s ease-in-out infinite",
  developing: "pw-type 0.45s ease-in-out infinite",
  quality_review: "pw-type 0.9s ease-in-out infinite",
  collaborating: "pw-bob 0.7s ease-in-out infinite",
  waiting_approval: "pw-bob 2.2s ease-in-out infinite",
  completed: "pw-jump 0.9s ease-in-out 3",
  idle: "pw-bob 4s ease-in-out infinite",
};

export function AgentAvatar({ seed, color, state = "idle", size = 40, title }: { seed: number; color: string; state?: AgentState; size?: number; title?: string }) {
  const skin = SKIN[seed % SKIN.length];
  const hair = HAIR[(seed >> 2) % HAIR.length];
  const visor = (seed >> 4) % 3 === 0;
  const dim = state === "offline" || state === "paused";
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={title ?? "agent"} style={{ animation: dim ? undefined : ANIM[state], opacity: dim ? 0.45 : 1, overflow: "visible" }}>
      {title && <title>{title}</title>}
      <ellipse cx="20" cy="38" rx="11" ry="2" fill="#000" opacity="0.35" />
      <path d="M8 38c0-8 5.5-12 12-12s12 4 12 12z" fill={color} />
      <path d="M17 26h6l-3 5z" fill="#0e0e16" opacity="0.5" />
      <circle cx="20" cy="16" r="8" fill={skin} />
      <path d={(seed >> 1) % 2 ? "M12 15c0-6 4-9 8-9s8 3 8 9c-2-3-5-4-8-4s-6 1-8 4z" : "M12 14c1-5 4-8 8-8 5 0 8 3 8 7l-3-1-5 2-4-2z"} fill={hair} />
      {visor ? <rect x="14" y="14" width="12" height="3.5" rx="1.7" fill="#22d3ee" opacity="0.9" /> : <><circle cx="17" cy="16" r="1" fill="#0e0e16" /><circle cx="23" cy="16" r="1" fill="#0e0e16" /></>}
      {state === "error" && <circle cx="31" cy="8" r="4.5" fill="#f43f5e"><animate attributeName="opacity" values="1;.3;1" dur="1s" repeatCount="indefinite" /></circle>}
      {state === "error" && <text x="31" y="10.5" textAnchor="middle" fontSize="7" fontWeight="700" fill="#fff">!</text>}
      {state === "waiting_approval" && <circle cx="31" cy="8" r="4" fill="#f59e0b" />}
      {state === "completed" && <path d="M28 8l2 2 4-4" stroke="#10b981" strokeWidth="2" fill="none" />}
    </svg>
  );
}

export const STATE_LABEL: Record<AgentState, string> = {
  idle: "Idle", researching: "Researching", designing: "Designing", developing: "Developing", collaborating: "Collaborating", quality_review: "Quality review",
  waiting_approval: "Waiting for approval", error: "Error", completed: "Completed", paused: "Paused", offline: "Not activated",
};
export const STATE_TONE: Record<AgentState, "muted" | "violet" | "cyan" | "emerald" | "amber" | "red"> = {
  idle: "muted", researching: "cyan", designing: "violet", developing: "violet", collaborating: "cyan", quality_review: "emerald",
  waiting_approval: "amber", error: "red", completed: "emerald", paused: "amber", offline: "muted",
};
