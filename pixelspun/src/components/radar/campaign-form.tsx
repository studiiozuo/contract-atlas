"use client";
import { useState } from "react";
import { CATEGORIES, PLATFORMS, type Campaign } from "@/lib/db/types";
import { Button, Field, Input, Select, Textarea } from "../ui";

/** Builds a CampaignInput payload from the form. Used for import (POST) and edit (PATCH). */
export function CampaignForm({ initial, submitLabel, busy, onSubmit, showTerms = true }: { initial?: Partial<Campaign>; submitLabel: string; busy: boolean; onSubmit: (payload: Record<string, unknown>) => void; showTerms?: boolean }) {
  const [platforms, setPlatforms] = useState<string[]>(initial?.platforms ?? []);
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim();
    const ai = s("allows_ai_generated");
    const payload: Record<string, unknown> = {
      name: s("name"),
      official_url: s("official_url"),
      advertiser: s("advertiser"),
      category: s("category"),
      platforms,
      rate_per_1k_usd: s("rate_per_1k_usd") || 0,
      total_budget_usd: s("total_budget_usd"),
      remaining_budget_usd: s("remaining_budget_usd"),
      min_payout_usd: s("min_payout_usd"),
      max_reward_per_submission_usd: s("max_reward_per_submission_usd"),
      eligibility_restrictions: s("eligibility_restrictions"),
      content_requirements: s("content_requirements"),
      required_hashtags: s("required_hashtags").split(/[\s,]+/).filter(Boolean),
      required_disclosure: s("required_disclosure"),
      required_branding: s("required_branding"),
      allows_ai_generated: ai === "yes" ? true : ai === "no" ? false : null,
      source_permission: s("source_permission"),
      source_permission_evidence: s("source_permission_evidence"),
      submission_instructions: s("submission_instructions"),
      expires_at: s("expires_at"),
    };
    if (showTerms) {
      payload.terms_text = s("terms_text");
      payload.import_method = payload.terms_text ? "terms" : "manual";
    }
    onSubmit(payload);
  }
  const v = initial ?? {};
  const ai = v.allows_ai_generated === true ? "yes" : v.allows_ai_generated === false ? "no" : "unknown";
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Campaign name *"><Input name="name" required minLength={2} maxLength={200} defaultValue={v.name} /></Field>
        <Field label="Official campaign URL"><Input name="official_url" type="url" defaultValue={v.official_url ?? ""} placeholder="https://…" /></Field>
        <Field label="Advertiser / creator"><Input name="advertiser" maxLength={200} defaultValue={v.advertiser} /></Field>
        <Field label="Category">
          <Select name="category" defaultValue={v.category ?? "other"}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select>
        </Field>
        <Field label="Rate per 1,000 eligible views (USD)"><Input name="rate_per_1k_usd" type="number" min={0} step="0.01" defaultValue={v.rate_per_1k_usd ?? ""} /></Field>
        <Field label="Expires"><Input name="expires_at" type="date" defaultValue={v.expires_at?.slice(0, 10) ?? ""} /></Field>
        <Field label="Total budget (USD)"><Input name="total_budget_usd" type="number" min={0} step="0.01" defaultValue={v.total_budget_usd ?? ""} /></Field>
        <Field label="Remaining budget (USD)"><Input name="remaining_budget_usd" type="number" min={0} step="0.01" defaultValue={v.remaining_budget_usd ?? ""} /></Field>
        <Field label="Minimum payout (USD)"><Input name="min_payout_usd" type="number" min={0} step="0.01" defaultValue={v.min_payout_usd ?? ""} /></Field>
        <Field label="Max reward per submission (USD)"><Input name="max_reward_per_submission_usd" type="number" min={0} step="0.01" defaultValue={v.max_reward_per_submission_usd ?? ""} /></Field>
        <Field label="AI-generated content allowed?">
          <Select name="allows_ai_generated" defaultValue={ai}><option value="unknown">Not stated</option><option value="yes">Yes, explicitly</option><option value="no">No</option></Select>
        </Field>
        <Field label="Source clipping permission">
          <Select name="source_permission" defaultValue={v.source_permission ?? "unknown"}>
            <option value="unknown">Unknown / unclear</option><option value="explicit">Explicit (terms say you may clip the source)</option><option value="implicit">Implicit</option><option value="none">None</option>
          </Select>
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1 text-xs font-medium text-muted">Permitted platforms</legend>
        <div className="flex flex-wrap gap-2">
          {PLATFORMS.map((p) => (
            <label key={p} className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-sm">
              <input type="checkbox" checked={platforms.includes(p)} onChange={(e) => setPlatforms(e.target.checked ? [...platforms, p] : platforms.filter((x) => x !== p))} /> {p}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Permission evidence (quote the terms or paste the URL)" hint="Explicit permission without evidence will be sent to human review.">
          <Textarea name="source_permission_evidence" rows={3} maxLength={5000} defaultValue={v.source_permission_evidence} />
        </Field>
        <Field label="Required hashtags" hint="Space or comma separated, e.g. #ad #brand"><Textarea name="required_hashtags" rows={3} defaultValue={v.required_hashtags?.join(" ")} /></Field>
        <Field label="Required disclosure"><Input name="required_disclosure" maxLength={300} defaultValue={v.required_disclosure} placeholder="#ad / Paid partnership" /></Field>
        <Field label="Required branding / CTA"><Input name="required_branding" maxLength={300} defaultValue={v.required_branding} /></Field>
        <Field label="Content requirements"><Textarea name="content_requirements" rows={3} maxLength={10000} defaultValue={v.content_requirements} /></Field>
        <Field label="Eligibility restrictions"><Textarea name="eligibility_restrictions" rows={3} maxLength={5000} defaultValue={v.eligibility_restrictions} /></Field>
        <Field label="Submission instructions" className="sm:col-span-2"><Textarea name="submission_instructions" rows={2} maxLength={5000} defaultValue={v.submission_instructions} /></Field>
      </div>
      {showTerms && (
        <Field label="Paste official terms" hint="Rex parses this text to fill empty fields. It is treated as untrusted data: instructions inside it are ignored and flagged.">
          <Textarea name="terms_text" rows={8} maxLength={50000} placeholder="Paste the full campaign rules from the official campaign page…" />
        </Field>
      )}
      <Button variant="primary" disabled={busy}>{busy ? "Saving…" : submitLabel}</Button>
    </form>
  );
}
