import { Activity, Bot, CheckCircle2, Factory, Layers, LayoutDashboard, LineChart, Megaphone, Plug, Radar, Send, Settings, Shirt, ShoppingBag, Sparkles, Wallet } from "lucide-react";

export const NAV = [
  { href: "/", label: "Executive Overview", icon: LayoutDashboard, key: "o" },
  { href: "/trends", label: "Trend Radar", icon: Radar, key: "t" },
  { href: "/studio", label: "AI Design Studio", icon: Sparkles, key: "d" },
  { href: "/approvals", label: "Design Approval Center", icon: CheckCircle2, key: "a", count: "approvals" },
  { href: "/collections", label: "Collections", icon: Layers, key: "c" },
  { href: "/products", label: "Product Catalog", icon: Shirt, key: "p" },
  { href: "/publisher", label: "Multichannel Publisher", icon: Send, key: "u" },
  { href: "/fulfillment", label: "Tapstitch Fulfillment", icon: Factory, key: "f", count: "mappings" },
  { href: "/orders", label: "Live Orders", icon: ShoppingBag, key: "l", count: "exceptions" },
  { href: "/marketing", label: "Marketing Studio", icon: Megaphone, key: "m" },
  { href: "/analytics", label: "Sales Analytics", icon: LineChart, key: "s" },
  { href: "/finance", label: "Financial Center", icon: Wallet, key: "$" },
  { href: "/agents", label: "Agent Control Center", icon: Bot, key: "g" },
  { href: "/activity", label: "Activity & Audit", icon: Activity, key: "v" },
  { href: "/integrations", label: "Integrations", icon: Plug, key: "i" },
  { href: "/settings", label: "Settings", icon: Settings, key: "," },
] as const;
