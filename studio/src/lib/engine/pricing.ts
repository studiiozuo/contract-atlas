// Proposal economics. Pure functions.
import type { Package } from "../types";

export interface Economics {
  priceUsd: number;
  estCostUsd: number;
  grossProfitUsd: number;
  marginPct: number;
}

export function economics(priceUsd: number, estCostUsd: number): Economics {
  const gp = priceUsd - estCostUsd;
  return { priceUsd, estCostUsd, grossProfitUsd: gp, marginPct: priceUsd > 0 ? Math.round((gp / priceUsd) * 1000) / 10 : 0 };
}

/** Line items for a package: production split so the client sees what they pay for. */
export function lineItemsFor(pkg: Package, extras: { label: string; amountUsd: number }[] = []) {
  const items = [{ label: `${pkg.name} package — ${pkg.episodes} × ~${pkg.episodeSeconds}s`, amountUsd: pkg.priceUsd }];
  return [...items, ...extras.filter((e) => e.amountUsd !== 0)];
}

export function proposalEconomics(pkg: Package, extras: { label: string; amountUsd: number; costUsd?: number }[] = []): Economics {
  const price = pkg.priceUsd + extras.reduce((s, e) => s + e.amountUsd, 0);
  const cost = pkg.estCostUsd + extras.reduce((s, e) => s + (e.costUsd ?? 0), 0);
  return economics(price, cost);
}

export const usd = (n: number | undefined, digits = 0) =>
  n === undefined || Number.isNaN(n) ? "—" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits, minimumFractionDigits: digits });
