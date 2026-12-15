# BATHTUB CEOs brand guide (v2)

The v2 rules cut the site down to fewer colours and bigger, calmer type. The tokens live in `src/styles.css` (`@theme`), with a copy in `design-system/tokens.json`. The type scale comes from `scripts/build-type.py`.

## Colour

The proportions are about 60 / 30 / 10. Bone and paper make up most of the page, carbon ink carries the text and dark bands, and a single accent covers the rest.

| Role | Token | Hex | Use it for | Never use it for |
|---|---|---|---|---|
| Canvas | `canvas` | #F2F1EC | Page background | — |
| Paper | `paper` | #FFFFFF | Cards, panels and inputs | Full-width sections |
| Ink | `fg` | #0C0D10 | Text, dark bands, secondary buttons | — |
| **Accent** | `pop` | #2E5BFF | Primary buttons, links, active tabs, progress bars, the highlighted word in a headline, focus rings | Body text |
| Signal | `bubble` | #FF5A1F | Small status signals: locked, demo, alert dots, the thank-you heart | Buttons, headline words, large surfaces |
| Volt | `sun` | #D4FF3A | The ticker strip, the highlighter swipe, numbers on carbon | Text on light backgrounds, buttons |
| Water | `aqua` | #4FD8E8 | Bubbles and water details only | UI states |

**Neutrals.** Every neutral shares the bone undertone:
- `surf-800` #E9E8E3
- `surf-700` #E7E6E0
- `surf-600` #D5D4CD
- `line` (ink at 12%)

Don't add cool greys.

**Text colours.**
- On light backgrounds: `fg` for primary text, `soft` #2A2D33 for body, `muted` #52555C for secondary text (6.6:1 contrast on canvas).
- On carbon: `on-dark-muted` #A3A6AE for secondary text, `pop-light` #8FA6FF for accent text.

**Status colours (data honesty).** These colours appear only in tags, so a reader can always tell verified data from estimates and demos.
- Verified: `ok` on `ok-tint`
- Estimate: `warn` on `warn-tint`
- Demo or simulated: `bubble-ink` on `bubble-tint`
- Info: `pop-dim` on `pop-tint`

**Backgrounds.**
- The page backdrop is canvas with one faint cobalt glow.
- No rainbow washes.
- No pastel gradients on cards.
- No per-feature accent colours: every CEO tool tab uses cobalt.

## Type

| Role | Face | Size | Notes |
|---|---|---|---|
| Display | **Orbitron** 700/900 | `--step-5` to `--step-8`; display-xl is capped at 108px | Futuristic, already wide: tracking stays near zero. Also used for big numerals. One accent word in cobalt at most. |
| Kicker | **Michroma** 400 | 12px caps, +0.08em | Section eyebrows only (a few words) |
| Lede | Tub Sans 400 | `--step-1`: 20px on phone, 23px on desktop | Line height 1.45 |
| Body | Tub Sans 400 | `--step-0`: 17px on phone, 18.5px on desktop | Line height 1.6 |
| UI | Tub Sans 600 | 15 to 16px | Buttons, tabs, nav |
| Label | Tub Mono caps | 13px, +0.03em | **Short labels only**, about 6 words at most |
| Fine print | Tub Sans 400 (`.fine`) | 14.5px, sentence case | Notes, disclaimers and anything sentence-length |
| Badge | Tub Mono caps | 12px floor | Tags such as DRAFT, FILED or ESTIMATE |

The scale is fluid and modular: 17px × 1.2 at 360px, rising to 18.5px × 1.25 at 1440px. The smaller ratio than v1 (1.333) keeps headlines big without letting them shout.

**Floors.** Badges never go below 12px, and all other UI text never goes below 13px. The only exceptions are SVG mockup and illustration labels.

**Font sources.** Orbitron and Michroma come from 1001fonts.com under the SIL OFL 1.1. Both have Reserved Font Names, so they are served unmodified (WOFF2 wrap only, no subsetting) under their own names. Sources and licences are in `design-system/fonts-src/`.

## Components

- **Kicker:** one cobalt dot, then a Michroma caps label.
- **Primary button:** cobalt with a carbon offset shadow.
- **Secondary button:** a ghost outline, or carbon fill when it sits on cobalt.
- **Cards:** paper on canvas, with a `line` border or a soft shadow.
- **Stat tiles:** cobalt, paper, and carbon with a volt number.
- **Callout panel** (Join the new executive class): cobalt, with canvas text and a carbon button.
- **Season 1 player:** cobalt is the accent for every episode.

## Do and don't

- Do let the accent mean "you can act here" or "this is the point".
- Don't add a new colour for a new feature. Use cobalt or a neutral.
- Don't set sentences in mono caps or in the display face.
- Don't set body copy in Orbitron or Michroma: they are for headlines and short labels.
- Don't use orange as decoration.
