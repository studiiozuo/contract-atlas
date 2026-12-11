# Content Guidelines

Applies to every page, product description, email, social post, video,
image and agent draft published under the ROH — Relics of Humanity name.

## 1. Voice

- **Respectful, curious, specific.** We are visitors learning from living
  traditions, not discoverers of "lost" or "exotic" cultures.
- Plain language over hype. Short sentences. Name places, techniques and
  people precisely — once verified.
- Streetwear confidence without fake urgency: bold typography, calm claims.
- Avoid: "primitive", "tribal" (as a style), "exotic", "untouched",
  "dying art" (unless a cited source and the makers themselves say so),
  "saving" a culture, "authentic" without evidence.
- Talk about money exactly: "an eligible portion of net merchandise
  contribution is allocated to expeditions" — never "100 % of proceeds",
  "donation", "charity", "invest" or "returns".

## 2. Honesty labels (exact text, from CONTRACT.md)

| Situation | Label |
|---|---|
| Figures from fixtures/demo | **DEMO DATA — not real transactions** |
| Relic not yet sourced | **COMING SOON — NOT YET SOURCED** |
| AI-generated image/video | **AI-generated concept — not documentary footage** |
| Cultural/historical fact not reviewed | **Provisional — pending cultural research review** |

Labels must be visible (not hidden in alt text only), adjacent to the content
they qualify, and not removed until the condition is resolved and the
resolution is recorded.

## 3. AI disclosure

- Every AI-generated or AI-edited visual carries the AI label on-site and in
  the caption of every social post.
- AI media is **concept art**. It is never presented as documentary footage,
  as a real place visited, or as a real artisan.
- No AI-generated faces presented as real artisans, community members or
  customers. No synthetic voices of real people.
- Product images generated from the garment design boards are marked as
  concepts until replaced by photos of physical samples.
- Asset metadata (`data/schemas/asset-metadata.schema.json`) records model,
  prompt, reference images, cost and approval for every generated asset.

## 4. Cultural sensitivity

- Every cultural claim needs a citation in the Archivist's dossier before the
  "Provisional" label can be removed. Prefer sources from within the
  community (makers, local institutions, scholars from the region).
- Invite review from people of the culture represented before publication;
  record who reviewed (with consent) or that no review was obtained.
- Do not use sacred, ceremonial or restricted motifs on merchandise.
  When unsure, don't.
- Political and safety context: for regions with travel advisories (e.g.
  expedition 004, Afghanistan) say plainly that production is remote/diaspora
  and that travel is not authorised. Don't sensationalise hardship.
- Keep the original apparel titles where the design boards use them
  (e.g. HAND-PULLED NOODLES apparel for the HAND-PULLED HERITAGE expedition).

## 5. Consent for names, likeness and voices

- Artisan names, faces, voices, workshops and quotes are published only with
  documented, informed consent (in a language the person understands),
  stating where and how long the material will be used and how to withdraw.
- Record consent reference in the relic / asset record (`artisan_consent`);
  without it, the field stays `false` and the person is not named.
- Minors: no identifiable images without guardian consent; avoid by default.
- Pay or credit contributors as agreed; never imply an endorsement that
  wasn't given.

## 6. No fake signals

Never publish or generate:

- fake scarcity ("only 3 left" when stock is not 3), fake countdowns,
- fake reviews, testimonials, ratings or "as seen in",
- invented supporter counts, funding totals or milestone progress,
- placeholder numbers without the DEMO label,
- stock photos or AI images implied to be our expeditions or artisans.

Supporter counts and funding figures come only from the engine
(`roh_get_funding_summary()`, `roh_get_platform_stats()`), which uses
settled data.

## 7. Multilingual typography

Use non-Latin scripts (Chinese, Japanese, Dari/Pashto, etc.) **only when the
text has been verified by a fluent speaker** for meaning, register and
correct glyphs/direction. Record the verifier. Never generate decorative
"script-like" text, never mirror or distort scripts, and never use machine
translation for printed garments. If unverified, use English only.

## 8. Relic terminology

"Relic" is a **brand concept for living craftsmanship** — objects made today
by living artisans carrying forward a tradition. ROH does **not** sell or
source:

- antiquities or archaeological objects,
- cultural property exported unlawfully or without documented provenance,
- restricted wildlife materials (e.g. ivory, tortoiseshell, protected
  species, CITES-listed materials without permits),
- antique textiles (e.g. historical Boro) presented as relics without
  provenance and export review.

Every relic needs: maker (with consent), materials, technique, production
date, sourcing documents, lawful export/import route and sanctions
screening where relevant. Until then it is labelled
**COMING SOON — NOT YET SOURCED** and cannot be purchased.

## 9. Garment fidelity

Product visuals and descriptions must match the approved design boards and
physical samples: typography, print artwork, garment colour, print
placement, front/back. The four founding boards are in `assets/references/`;
garment colour "BLK" is acid-washed black as shown on the boards
(`color_status: board_reference_acid_wash_black`). The blank supplier's shade
still has to be matched at sampling.

Product images are cut directly from the boards (`scripts/garment-cutouts/`):
the boards' own pixels, nothing redrawn or generated. Always caption them as
design-board renders, not photographs of produced garments. Do not repeat
the boards' "production ready" wording as a claim: nothing is production
ready until samples are approved.

## 10. Review checklist before any publication approval

- [ ] Honesty labels present where required
- [ ] Claims cited or labelled provisional
- [ ] Consent recorded for every identifiable person
- [ ] AI media labelled
- [ ] Money language matches `FINANCIAL_MODEL.md` and policy pages
- [ ] No fake scarcity/reviews/counts
- [ ] Non-Latin text verified
- [ ] `website_publication` / `product_publication` approval obtained
