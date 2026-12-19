// Navigation registry shared by the sidebar, the mobile bottom bar and the command palette.
import { Bot, Briefcase, Building2, CircleDollarSign, FolderKanban, GraduationCap, Handshake, LayoutGrid, Plug, Radar, Settings, ShieldCheck, Stamp, Store, Trophy, Workflow, type LucideIcon } from "lucide-react";

export interface NavItem { href: string; label: string; short: string; icon: LucideIcon; group: "Command" | "Operations" | "Delivery" | "Growth" | "System"; keywords?: string }

export const NAV: NavItem[] = [
  { href: "/workforce", label: "CEO Command Center", short: "Home", icon: LayoutGrid, group: "Command", keywords: "dashboard overview kpi" },
  { href: "/workforce/approvals", label: "Approval Center", short: "Approvals", icon: Stamp, group: "Command", keywords: "approve review queue" },
  { href: "/workforce/hq", label: "Virtual Headquarters", short: "HQ", icon: Building2, group: "Command", keywords: "office floor 3d" },
  { href: "/workforce/agents", label: "Agent Workforce", short: "Agents", icon: Bot, group: "Command", keywords: "roster team" },
  { href: "/workforce/radar", label: "Opportunity Radar", short: "Radar", icon: Radar, group: "Operations", keywords: "leads import score" },
  { href: "/workforce/fiverr", label: "Fiverr Operations", short: "Fiverr", icon: Store, group: "Operations" },
  { href: "/workforce/upwork", label: "Upwork Operations", short: "Upwork", icon: Briefcase, group: "Operations", keywords: "proposals connects" },
  { href: "/workforce/direct", label: "Direct Client Operations", short: "Direct", icon: Handshake, group: "Operations", keywords: "clients contracts" },
  { href: "/workforce/projects", label: "Project Management", short: "Projects", icon: FolderKanban, group: "Delivery" },
  { href: "/workforce/production", label: "Production Pipeline", short: "Production", icon: Workflow, group: "Delivery", keywords: "tasks steps" },
  { href: "/workforce/quality", label: "Quality Control", short: "Quality", icon: ShieldCheck, group: "Delivery", keywords: "qa review" },
  { href: "/workforce/revenue", label: "Revenue Intelligence", short: "Revenue", icon: CircleDollarSign, group: "Growth", keywords: "finance payments profit" },
  { href: "/workforce/training", label: "Agent Training", short: "Training", icon: GraduationCap, group: "Growth", keywords: "prompts" },
  { href: "/workforce/achievements", label: "Achievements", short: "Badges", icon: Trophy, group: "Growth", keywords: "xp promotions badges" },
  { href: "/workforce/integrations", label: "Integrations", short: "Integrations", icon: Plug, group: "System", keywords: "connections api" },
  { href: "/workforce/settings", label: "System Settings", short: "Settings", icon: Settings, group: "System", keywords: "caps mode live" },
];

/** The four destinations pinned to the mobile bottom bar; everything else lives under "More". */
export const MOBILE_PRIMARY = ["/workforce", "/workforce/approvals", "/workforce/agents", "/workforce/revenue"];

export const isActive = (path: string, href: string) => (href === "/workforce" ? path === href : path === href || path.startsWith(`${href}/`));
