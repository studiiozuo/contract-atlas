// Deterministic eligibility analyst: maps extracted requirements to the company profile.
// Rule: a requirement is only ever marked verified_compliant when the matching profile credential
// is itself marked verified. Everything else stays pending or not_compliant.
import type { CompanyProfile, ComplianceStatus, Requirement } from "../types";

function amounts(text: string): number[] {
  const out: number[] = [];
  const re = /\$\s?([\d,.]+)\s*(million|m\b|k\b|thousand)?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let v = Number(m[1].replace(/,/g, ""));
    const unit = (m[2] ?? "").toLowerCase();
    if (unit.startsWith("m")) v *= 1_000_000;
    else if (unit.startsWith("k") || unit === "thousand") v *= 1_000;
    if (!Number.isNaN(v)) out.push(v);
  }
  return out;
}

const has = (t: string, ...words: string[]) => words.some((w) => t.includes(w));

export function evaluateRequirement(r: Requirement, p: CompanyProfile): { compliance: ComplianceStatus; note: string } {
  const t = r.text.toLowerCase();
  const pending = (note: string) => ({ compliance: "pending_verification" as const, note });
  const verified = (note: string) => ({ compliance: "verified_compliant" as const, note });
  const fail = (note: string) => ({ compliance: "not_compliant" as const, note });

  switch (r.category) {
    case "registration": {
      if (has(t, "cage")) return p.cageCode && p.samRegistered.verified ? verified(`CAGE ${p.cageCode} on verified SAM record`) : pending("CAGE code not on file or SAM not verified");
      if (has(t, "sam", "uei", "system for award management"))
        return p.samRegistered.verified ? verified(`SAM registration verified${p.uei ? `, UEI ${p.uei}` : ""}`) : pending("SAM.gov registration not verified in profile");
      return pending("Registration requirement needs manual check");
    }
    case "set_aside": {
      const match = p.designations.find((d) => t.includes(d.name.toLowerCase()));
      if (!match) return fail("No matching socio-economic designation on profile");
      return match.verified ? verified(`${match.name} verified`) : pending(`${match.name} claimed but not verified`);
    }
    case "certification": {
      const match = p.certifications.find((c) => t.includes(c.name.toLowerCase()));
      if (match) return match.verified ? verified(`${match.name} verified`) : pending(`${match.name} on profile but unverified`);
      return r.mandatory ? fail("No matching certification on profile. Update the profile if you hold it.") : pending("Optional certification not on profile");
    }
    case "insurance": {
      const need = Math.max(0, ...amounts(r.text));
      const haveGl = p.insurance.generalLiability;
      const have = has(t, "professional", "errors and omissions", "e&o") ? p.insurance.professionalLiability : haveGl;
      if (!need) return pending("Insurance amount not parsed; check manually");
      if (have < need) return fail(`Requires $${need.toLocaleString()}; profile shows $${have.toLocaleString()}`);
      return p.insurance.verified ? verified(`Coverage $${have.toLocaleString()} ≥ $${need.toLocaleString()}`) : pending("Coverage looks sufficient but certificate is unverified");
    }
    case "bonding": {
      const need = Math.max(0, ...amounts(r.text));
      if (!need) return p.bondingCapacity > 0 ? pending("Bond amount not stated; capacity on file") : pending("Bond required; no bonding capacity on file");
      return p.bondingCapacity >= need ? pending(`Bonding capacity $${p.bondingCapacity.toLocaleString()} ≥ $${need.toLocaleString()}; confirm with surety`) : fail(`Bond of $${need.toLocaleString()} exceeds capacity $${p.bondingCapacity.toLocaleString()}`);
    }
    case "security": {
      const clr = p.certifications.find((c) => /clearance|fcl/i.test(c.name));
      if (has(t, "clearance", "secret", "fcl")) return clr?.verified ? verified(`${clr.name} verified`) : fail("Security clearance required; none verified on profile");
      return pending("Security requirement needs manual review");
    }
    case "past_performance": {
      const v = p.pastPerformance.filter((x) => x.verified);
      if (!p.pastPerformance.length) return r.mandatory ? fail("No past performance on file") : pending("No past performance on file");
      return v.length ? pending(`${v.length} verified reference(s); confirm relevance`) : pending("Past performance on file is unverified");
    }
    case "domestic_sourcing":
      return pending("Confirm country of origin (BAA/TAA/Berry Amendment) with supplier documentation");
    default:
      return { compliance: r.compliance, note: r.complianceNote ?? "" };
  }
}

export function evaluateAll(reqs: Requirement[], p: CompanyProfile): Requirement[] {
  return reqs.map((r) => {
    if (r.compliance === "not_applicable") return r;
    const e = evaluateRequirement(r, p);
    return { ...r, compliance: e.compliance, complianceNote: e.note };
  });
}
