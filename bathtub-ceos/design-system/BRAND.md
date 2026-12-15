# BATHTUB CEOs brand guide (v2)

The v2 rules cut the site down to fewer colours and bigger, calmer type. The tokens live in `src/styles.css` (`@theme`), with a copy in `design-system/tokens.json`. The type scale comes from `scripts/build-type.py`.

## Colour

The proportions are about 60 / 30 / 10. Bone and paper make up most of the page, carbon ink carries the text and dark bands, and a single accent covers the rest.

| Role | Token | Hex | Use it for | Never use it for |
|---|---|---|---|---|
| Canvas | `canvas` | #F2F2ED | Page background | — |
| Paper | `paper` | #FFFFFF | Cards, panels and inputs | Full-width sections |
| Ink | `fg` | #101114 | Text, dark bands, secondary buttons | — |
| **Accent** | `pop` | #3154FF | Primary buttons, links, active tabs, progress bars, the highlighted word in a headline, focus rings | Body text |
| Signal | `bubble` | #FF5722 | Small status signals: locked, demo, alert dots, the thank-you heart | Buttons, headline words, large surfaces |
| Volt | `sun` | #C8FF28 | The ticker strip, the highlighter swipe, numbers on carbon | Text on light backgrounds, buttons |
| Water | `aqua` | #B8F5FF | Bubbles and water details only | UI states |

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

Four families, no more. Every size, tracking value and component is defined once in `src/typography.css`.

| Role | Face | Size | Notes |
|---|---|---|---|
| Hero headline (`.hero-headline`) | **Unbounded** 700 (Tub Display) | 42 to 120px (`--fs-hero`) | Caps, line height .92, tracking -0.05em. Masked word reveal on load. |
| Section heading (`.section-heading`, `.display-lg`) | Unbounded 700 | 34 to 76px (`--fs-section`) | Caps, tracking -0.04em. Masked word reveal on scroll. |
| Editorial accent (`.ed`, `.accent-ceo`) | **Bodoni Moda Italic** 500 (Tub Editorial) | 1.1em of its headline | One word or a short phrase per headline, in cobalt. Keeps its own case. |
| Outline (`.outline-text`) | Unbounded 800, overlap-free cut | inherits | One word at most per headline. |
| Episode number (`.ep-num`, stat cards) | Unbounded 800 | 64 to 144px (`--fs-epnum`) | Tabular figures, tracking -0.06em. |
| Technical label (`.tl`, `.kicker`) | **IBM Plex Mono** 500 (Tub Mono) | 12 to 14px (`--fs-label`) | Caps, +0.12em. Statuses, counters, metadata, nav labels. About six words at most. |
| Body | **Manrope** 400 (Tub Sans) | 16 to 18px (`--fs-body`) | Line height 1.6. Sentence case. |
| Lede | Manrope 500 | `--step-1` | Line height 1.45 |
| Buttons | Manrope 700 | 15 to 16px (`--fs-button`) | Sentence case |
| Fine print (`.fine`) | Manrope 400 | 14.5px | Notes, disclaimers and anything sentence-length |

**Motion.** Headlines rise word by word out of a mask (no flips, bounces, flashes or glitches). Only the home hero has the variable-weight lens. The studio credits reveal line by line, like opening credits. The ticker runs slowly (60s loop) and stops under reduced motion. Underlines draw once, and only on one word per section.

**Font sources.** All four families are SIL OFL 1.1, installed from npm (@fontsource) and subset locally; no Google Fonts requests. Licences are copied into `preview/assets/fonts/LICENSES.txt` on every build. Unbounded's slanted stems on E, I and R are part of its design.

## Components

- **Kicker:** a small cobalt square, then an IBM Plex Mono caps label.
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
- Don't set body copy in Unbounded or Bodoni: they are for headlines, numbers and single accent words.
- Don't put more than one editorial word, one outline word or one underline in a headline.
- Don't use orange as decoration.
