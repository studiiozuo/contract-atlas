// Portfolio Matching Agent — ranks portfolio projects for a prospect. Pure function.
import type { Company, CreativeConcept, IndustryRow, PortfolioProject } from "../types";

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) ?? []);

export function matchPortfolio(company: Company, industry: Omit<IndustryRow, "id">, projects: PortfolioProject[], concepts: CreativeConcept[] = [], limit = 3) {
  const desc = words(`${company.description ?? ""} ${company.animationOpportunity ?? ""}`);
  const styles = concepts.map((c) => c.animationStyle.toLowerCase());
  return projects
    .map((p) => {
      let score = 0;
      const why: string[] = [];
      if (p.industries.some((x) => x.toLowerCase() === company.industry.toLowerCase())) {
        score += 4;
        why.push(`made for ${company.industry}`);
      }
      const catIdx = industry.categories.findIndex((c) => c.toLowerCase() === p.category.toLowerCase());
      if (catIdx >= 0) {
        score += 3 - Math.min(2, catIdx * 0.5);
        why.push(`${p.category} suits this industry`);
      }
      if (styles.some((s) => p.styles.some((ps) => s.includes(ps.toLowerCase())))) {
        score += 1.5;
        why.push("matches a proposed animation style");
      }
      const overlap = [...p.tags, ...words(p.description)].filter((t) => desc.has(String(t).toLowerCase())).length;
      if (overlap) {
        score += Math.min(3, overlap);
        why.push(`${overlap} topic overlap(s)`);
      }
      if (p.kind === "commissioned") score += 0.5;
      return { project: p, score: Math.round(score * 10) / 10, why };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
