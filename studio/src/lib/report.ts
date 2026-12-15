import "server-only";
import type { LeadProfile } from "./leads";
import { db } from "./db";
import type { PortfolioProject } from "./types";
import { TIER_LABEL } from "./engine/scoring";
import { usd } from "./engine/pricing";

/** Exportable intelligence report — every fact carries its source and provenance label. */
export async function companyReportMarkdown(p: LeadProfile): Promise<string> {
  const c = p.company;
  const projects = await db.list<PortfolioProject>("portfolio_projects");
  const L: string[] = [];
  L.push(`# ${c.name} — lead intelligence report`);
  if (c.demo) L.push(`> **DEMONSTRATION DATA — fictional company.**`);
  L.push(`Generated ${new Date().toISOString().slice(0, 10)} · ${c.website} · ${c.industry} · ${[c.city, c.state, c.country].filter(Boolean).join(", ") || "location unknown"}`);
  L.push(`## Summary\n- Score: **${c.score ?? "—"}** (${c.tier ? TIER_LABEL[c.tier] : "unscored"})\n- Stage: ${c.stage}\n- Estimated contract value (estimate): ${usd(c.estimatedValueUsd)}\n- Recurring potential (estimate): ${c.recurringPotential ?? "—"} (${usd(c.recurringMonthlyUsd)}/mo)\n- Buying intent: ${c.buyingIntent ?? "none"}\n- Confidence: ${c.confidence}\n- Last verified: ${c.lastVerifiedAt?.slice(0, 10) ?? "never"}\n- Next action: ${c.nextAction ?? "—"}`);
  L.push(`## Description\n${c.description ?? "Unknown"} _(${c.descriptionSource ?? "unverified"})_`);
  if (p.audit) {
    L.push(`## Website intelligence (${p.audit.fetchedAt.slice(0, 10)}, ${p.audit.url})\n- Video on site: ${p.audit.hasVideo ? `yes (${p.audit.videoEmbeds.length})` : "no"}\n- Animation mentioned: ${p.audit.animationMentioned ? "yes" : "no"}\n- Complexity signals: ${p.audit.productComplexityHints.join(", ") || "none"}`);
    if (p.audit.interpretation) L.push(`### ${p.audit.interpretationBy === "ai" ? "AI interpretation" : "Rule-based interpretation"}\n${p.audit.interpretation.opportunityReport}\n\nMissing animation assets:\n${p.audit.interpretation.missingAnimationAssets.map((x) => `- ${x}`).join("\n")}`);
  }
  if (p.score) L.push(`## Score breakdown\n| Criterion | Points | Evidence | Missing |\n|---|---|---|---|\n${p.score.breakdown.map((b) => `| ${b.label} | ${b.points}/${b.max} | ${b.evidence.map((e) => `${e.text} [${e.provenance}]`).join("; ")} | ${b.missing.join("; ")} |`).join("\n")}`);
  L.push(`## Decision-makers\n${p.contacts.map((x) => `- ${x.name}, ${x.title}${x.email ? ` — ${x.email}` : ""} (${x.verification}; source ${x.source})`).join("\n") || "None identified"}`);
  L.push(`## Funding\n${p.funding.map((f) => `- ${f.kind}${f.round ? ` ${f.round}` : ""}${f.amountUsd ? ` ${usd(f.amountUsd)}` : ""}${f.announcedOn ? ` (${f.announcedOn})` : ""} — ${f.sourceUrl} [${f.provenance}, ${f.confidence} confidence]`).join("\n") || "None found"}`);
  L.push(`## Buying signals\n${p.signals.map((s) => `- **${s.classification}** ${s.title} — ${s.sourceUrl}`).join("\n") || "None found"}`);
  L.push(`## Social media\n${p.social.map((s) => `- ${s.platform}: ${s.url} (${s.dataSource}${s.postsLast30Days !== undefined ? `, ${s.postsLast30Days} posts/30d` : ""})`).join("\n") || "None"}`);
  if (p.competitors[0]) L.push(`## Competitors (AI interpretation)\n${p.competitors[0].competitors.map((x) => `- ${x.name}${x.url ? ` ${x.url}` : ""}: ${x.notes}`).join("\n")}\n\nRecommendations:\n${p.competitors[0].recommendations.map((x) => `- ${x}`).join("\n")}`);
  L.push(`## Creative concepts\n${p.concepts.slice(0, 3).map((x) => `### ${x.title} (${x.generatedBy})\n${x.storyline}\n- Style: ${x.animationStyle}\n- ${x.episodes} × ${x.episodeSeconds}s · budget ${usd(x.budgetUsd)}\n- Distribution: ${x.distribution}`).join("\n\n") || "None yet"}`);
  L.push(`## Portfolio matches\n${(c.portfolioMatches ?? []).map((m) => { const pr = projects.find((x) => x.id === m.projectId); return pr ? `- ${pr.title} (${pr.kind}) — ${m.why.join(", ")}` : ""; }).filter(Boolean).join("\n") || "None"}`);
  L.push(`## Communication history\n${p.comms.map((m) => `- ${m.at.slice(0, 10)} ${m.direction} ${m.channel}: ${m.summary}`).join("\n") || "None"}`);
  L.push(`## Research citations\n${[...new Set(p.sources.map((s) => s.url))].map((u) => `- ${u}`).join("\n") || "None"}`);
  return L.join("\n\n");
}
