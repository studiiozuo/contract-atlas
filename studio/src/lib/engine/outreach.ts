// Outreach Intelligence — template drafts (used without Claude) and the compliance gate that every
// message must pass before it can be approved or sent. Pure functions.
import type { Company, Contact, CreativeConcept, OutreachChannel, OutreachMessage, PortfolioProject, Settings, Suppression, WebsiteAudit } from "../types";

export interface DraftInput {
  company: Company;
  contact?: Contact;
  concept?: CreativeConcept;
  portfolio: PortfolioProject[];
  audit?: WebsiteAudit | null;
  settings: Settings;
  channel: OutreachChannel;
}

/** A specific, verified reference to the prospect's business — or null if we have none. */
export function verifiedReference(i: DraftInput): string | null {
  const h = i.audit?.headings?.find((x) => x.length > 12 && x.length < 120);
  if (h && !i.audit?.error) return `your site's "${h}"`;
  if (i.audit?.metaDescription) return `how you describe ${i.company.name}: "${i.audit.metaDescription.slice(0, 110)}"`;
  if (i.company.description && i.company.descriptionSource === "verified") return `${i.company.name}'s work on ${i.company.description.slice(0, 90)}`;
  return null;
}

export function templateDrafts(i: DraftInput): Pick<OutreachMessage, "variant" | "subject" | "body">[] {
  const first = i.contact?.name.split(" ")[0] ?? "there";
  const ref = verifiedReference(i) ?? `${i.company.name}`;
  const opp = i.company.animationOpportunity ?? (i.audit && !i.audit.hasVideo ? "there's no video on your site yet" : "your content could become a recurring animated series");
  const concept = i.concept;
  const pf = i.portfolio.slice(0, 2).map((p) => `• ${p.title}${p.kind === "demonstration" ? " (studio demo)" : ""}${p.externalUrl || p.videoUrl ? ` — ${p.externalUrl ?? p.videoUrl}` : ""}`).join("\n");
  const sig = `${i.settings.senderName || "[Your name]"}\n${i.settings.studioName}${i.settings.website ? `\n${i.settings.website}` : ""}`;
  return [
    {
      variant: "short",
      subject: `An animated idea for ${i.company.name}`,
      body: `Hi ${first},\n\nI came across ${ref}. One thing stood out: ${opp}.\n\nWe're an AI-assisted animation studio. I sketched a quick idea for you${concept ? ` — "${concept.title}", ${concept.episodes} × ${concept.episodeSeconds}s in ${concept.animationStyle}` : ""}.\n\nRelevant work:\n${pf || "• [Add a portfolio link]"}\n\nWould a 15-minute call next week be useful?\n\n${sig}`,
    },
    {
      variant: "creative",
      subject: `${concept?.title ?? `A short series for ${i.company.name}`}`,
      body: `Hi ${first},\n\nAfter looking at ${ref}, here's a concept built for ${i.company.name}:\n\n${concept ? `"${concept.title}" — ${concept.storyline}\nStyle: ${concept.animationStyle}. Format: ${concept.episodes} episodes × ~${concept.episodeSeconds}s. Distribution: ${concept.distribution}.` : `[Concept summary]`}\n\nWhy now: ${opp}.\n\nSamples close to this direction:\n${pf || "• [Add a portfolio link]"}\n\nIf it resonates, I can turn this into a one-page treatment. Want me to send it over?\n\n${sig}`,
    },
    {
      variant: "executive",
      subject: `Animated content program for ${i.company.name} — proposal outline`,
      body: `Hi ${first},\n\nA brief business case, based on ${ref}:\n\n1. Opportunity: ${opp}.\n2. Proposal: ${concept ? `${concept.episodes}-episode "${concept.title}" (${concept.animationStyle})` : "a 10-episode animated season"}, produced with our AI-assisted pipeline for faster turnaround.\n3. Investment: seasons start at $${(i.settings.packages.find((p) => p.id === "season")?.priceUsd ?? 2000).toLocaleString()} for 10 × ~90s episodes; a $${(i.settings.packages.find((p) => p.id === "pilot")?.priceUsd ?? 300).toLocaleString()} pilot lets you judge the quality first.\n4. Proof:\n${pf || "• [Add a portfolio link]"}\n\nWould you like the full proposal, or a 20-minute walkthrough?\n\n${sig}`,
    },
  ];
}

export function complianceFooter(settings: Settings, unsubscribeUrl: string) {
  return `\n\n—\n${settings.studioName}${settings.postalAddress ? ` · ${settings.postalAddress}` : ""}\nYou're receiving this one-to-one business email because of your public role at your company. Not interested? Unsubscribe: ${unsubscribeUrl}`;
}

/** Every rule must pass before a message can be approved; email adds CAN-SPAM requirements. */
export function complianceChecks(m: Pick<OutreachMessage, "channel" | "to" | "body" | "subject">, ctx: { company: Company; contact?: Contact; suppressed: Suppression[]; settings: Settings; hasVerifiedReference: boolean }): OutreachMessage["checks"] {
  const checks: OutreachMessage["checks"] = [];
  const email = (m.to ?? ctx.contact?.email ?? "").toLowerCase();
  const domain = email.split("@")[1];
  const sup = ctx.suppressed.find((s) => (s.kind === "email" && s.value === email) || (s.kind === "domain" && (s.value === domain || s.value === ctx.company.domain)));
  checks.push({ rule: "Not on suppression list", ok: !sup, note: sup ? `Suppressed (${sup.reason})` : "Clear" });
  checks.push({ rule: "Verified reference to the prospect's business", ok: ctx.hasVerifiedReference, note: ctx.hasVerifiedReference ? "Draft cites verified website content" : "Run Website Intelligence first — no verified fact to reference" });
  checks.push({ rule: "No unfilled placeholders", ok: !/\[(your name|add a portfolio link|concept summary)[^\]]*\]/i.test(m.body), note: /\[[^\]]+\]/.test(m.body) ? "Replace the bracketed placeholders" : "OK" });
  checks.push({ rule: "No unverifiable claims", ok: !/\bguarantee|\bguaranteed|\b\d+x (more|roi)\b|#1\b/i.test(m.body), note: "No guarantees or invented statistics" });
  if (ctx.company.demo) checks.push({ rule: "Not a demonstration record", ok: false, note: "Demo companies are fictional and can never be contacted" });
  if (m.channel === "email") {
    checks.push({ rule: "Recipient is a publicly listed business email", ok: Boolean(email && ctx.contact?.email === email && ctx.contact?.verification === "verified"), note: email ? (ctx.contact?.verification === "verified" ? `Listed at ${ctx.contact.emailSource ?? ctx.contact.source}` : "Contact not verified") : "No recipient email" });
    checks.push({ rule: "Truthful, non-deceptive subject line", ok: Boolean(m.subject && !/^(re|fwd?):/i.test(m.subject.trim())), note: "No fake Re:/Fwd:" });
    checks.push({ rule: "Physical postal address set (CAN-SPAM)", ok: Boolean(ctx.settings.postalAddress.trim()), note: ctx.settings.postalAddress ? "Included in footer" : "Add it in Settings" });
    checks.push({ rule: "Sender identity set", ok: Boolean(ctx.settings.senderEmail && ctx.settings.senderName), note: ctx.settings.senderEmail || "Add sender name and email in Settings" });
    checks.push({ rule: "Unsubscribe link included", ok: true, note: "Added automatically to the footer and List-Unsubscribe header" });
  } else {
    checks.push({ rule: "Platform rules", ok: true, note: m.channel === "linkedin" ? "Send manually from your own LinkedIn account — no automation" : m.channel === "contact_form" ? "Submit manually on the company's contact page" : "Send manually; respect the platform's messaging limits" });
  }
  return checks;
}
