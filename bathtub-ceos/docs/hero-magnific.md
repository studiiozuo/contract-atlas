# Hero founder image — Magnific enhancement (manual workflow)

**Status: Magnific has NOT been run on this image.** No Magnific connector or
API was available in the build environment, and nothing in this repository
calls Magnific. The hero currently uses the existing AI-generated campaign
render (`higgsfield/raw/office-bathtub.png`), sharpened with a free local
Real-ESRGAN pass and cut out locally. Rebuild it with:

```sh
python3 scripts/enhance-hero-free.py
HERO_SRC=higgsfield/raw/office-bathtub.enhanced.png python3 scripts/build-hero-ceo.py
```

## What the site uses today

| Step | Tool | Where |
| --- | --- | --- |
| Source render (AI-generated campaign image) | Higgsfield, earlier in the project | `higgsfield/raw/office-bathtub.png` (gitignored) |
| Free detail enhancement: Real-ESRGAN x4plus (BSD-3), brought back to 2×, blended 70 % with a plain upscale, plus fine grain. GFPGAN face restoration is available but **off** because it redrew the face. | Real-ESRGAN via spandrel, local, no cost | `scripts/enhance-hero-free.py` → `higgsfield/raw/office-bathtub.enhanced.png` (gitignored) |
| Background removal + tub edge seal + hole fill | rembg `isnet-general-use`, scipy | `scripts/build-hero-ceo.py` |
| Gold "BC" lapel monogram (subtle robe branding) | Pillow, drawn on the robe and shaded by the fabric | `scripts/build-hero-ceo.py` (`BADGE`) |
| Transparent AVIF + WebP at 640 / 960 / 1400 px | Pillow | `preview/assets/img/hero-ceo-*.{avif,webp}` |

The alt text says the image is AI-generated. Keep that wording unless a real
photo shoot replaces it.

## Manual enhancement with Magnific (when a founder chooses to)

Running Magnific costs credits, so it needs founder approval first (see
`approvals/`). Then:

1. Open `higgsfield/raw/office-bathtub.png` (the original, before cut-out) in
   Magnific's Upscaler.
2. Suggested settings: scale 2×, optimised for **Portraits (soft)**,
   creativity 0–1, HDR 1–2, resemblance 3–4, fractality 0. Keep creativity low
   so the face, hands and phone are not redrawn.
3. Prompt: `photorealistic portrait, natural skin texture, realistic hands
   holding a smartphone, plush white terry bathrobe, clawfoot bathtub with gold
   feet, soft cinematic key light, shallow depth of field`.
4. Check the hands (finger count, phone grip), the face and the robe weave at
   100 % before accepting. Reject any result that looks plastic or CGI.
5. Save the result over `higgsfield/raw/office-bathtub.png`, keeping the
   original as `office-bathtub.orig.png`.
6. Rebuild the hero assets:

   ```sh
   python3 scripts/build-hero-ceo.py
   npm run build
   ```

   If the upscale changed the image size, the script scales the monogram
   position with it. Check `preview/assets/img/hero-ceo-1400.webp` to make
   sure the "BC" sits on the left lapel.
7. Record what was done in the approval log (who approved the spend, the date,
   and the Magnific settings). Only then may the site or any post say the image
   was enhanced with Magnific.

## Never

- Never say Magnific was used until steps 1–7 have actually happened.
- Never show electrical equipment plugged in near the water. The scene uses
  only a smartphone.
- Never present the dashboard numbers next to the founder as real. They are
  simulated in `preview/assets/js/hero.js` and labelled "Demo" on the page.

## Update — bubble bath hero (no person)

The hero no longer shows the founder. `scripts/build-hero-bubble.py` starts from the same
AI-generated tub render, keeps the clawfoot tub, clears everything above the foam line and
paints the inside of the tub with procedurally rendered bubble bath (shaded foam puffs, a fine
bubble texture and a few thin-film bubbles), with a drawn smartphone propped in the foam.
No body parts remain in the image. Output: `preview/assets/img/hero-bath-*.{avif,webp}`.
Cost: none (local Python: rembg, NumPy, SciPy, Pillow). Higgsfield was not used for this
version (the account had 0.25 credits; a new render was quoted at 2).

    python3 scripts/build-hero-bubble.py

The rising, poppable bubbles, the gloss sweep and the "Bubble mode" sticker are live effects
in `assets/js/hero.js` and `src/styles.css`; they are decorative and switch off under
prefers-reduced-motion.

### Magnific pass for the bubble bath hero (manual — not run by the build)

There is still no Magnific connection in this workspace, so nothing here claims Magnific ran.

1. `python3 scripts/build-hero-bubble.py` writes `higgsfield/raw/bubble-for-magnific.png`
   (1744×1906, the hero on a flat #F2F2ED background).
2. In Magnific (Upscaler), suggested starting settings:
   - Scale 2×, Optimized for: **3D renders** (falls back to "Standard")
   - Creativity **2–3** (higher starts inventing new shapes in the foam and on the phone)
   - HDR **2**, Resemblance **5–6**, Fractality **2**, Engine: **Illusio** or **Sharpy**
   - Prompt: "photoreal bubble bath foam heaped in a white enamel clawfoot bathtub,
     fine soap bubbles, iridescent highlights, gold claw feet, smartphone resting in the foam,
     soft daylight, no people"
   - Do not crop or change the aspect ratio.
3. Download the PNG and run
   `python3 scripts/import-magnific-hero.py path/to/result.png`.
   It reuses the render's cut-out mask, so edges and the phone anchor stay the same.
4. `npm run build`, check the page, commit.

## Live foam effects (and the open-source scan behind them)

`scripts/find-bubble-effects.py` searches GitHub and npm for bubble / foam / thin-film effects
with licences a commercial site can ship and writes `docs/bubble-effects-scan.md`. The common
thread in the projects that model real soap film (e.g. thin-film iridescence simulations,
iridescent metaball shaders) is thin-film interference. Rather than add a library, the hero
implements that directly, with no new dependency and no code copied:

- **Foam crown** (canvas, `bubbleBath` in `assets/js/hero.js`): soft, lit foam puffs along the top
  edge of the foam (found from `hero-bath-foam.webp`) that breathe and bob; their feathered rims, plus
  a feathered edge baked into the image, dissolve the foam into the page. Small bubbles swell on the
  foam surface and pop, and a faint mist lifts off it. (An earlier WebGL cell shader was dropped: it
  read as grey lines on phones.)
- **Rising bubbles** (canvas): sprites coloured by thin-film reflectance at 650 / 532 / 450 nm for
  a water film (n ≈ 1.33) whose thickness drains toward the top, with Fresnel rims, a window
  reflection, swirl and wobble; hover or tap pops them.

Both run at ~30 fps, pause off-screen, fall back silently without WebGL, and are off under
prefers-reduced-motion.

## Module circles (phone modules)

The AI Animation Studio circle was removed; four modules remain (Workforce, Commerce, Media, Command).
Effects were chosen from an open-source scan (`python3 scripts/find-ui-effects.py` writes
`docs/ui-effects-scan.md`: GitHub repos pushed in the last 18 months plus npm, permissive licences only).
The leading trends were liquid glass, spring-physics magnetic buttons, gooey/jelly morphs, border beams
and ripples. Those libraries are mostly React-only, so the techniques are re-implemented in plain JS/CSS
in `hero.js` and `styles.css`, with no new dependency:

- Glass circle with a cursor-tracked specular glint (frosted `backdrop-filter`).
- Border beam: a lime-to-blue arc travels round each rim (`@property --cx-beam`), faster on hover/open.
- Spring magnet + jelly: a damped spring pulls the circle toward the cursor; it stretches along its
  direction of travel and squashes on press.
- Click splash: a lime ripple ring plus droplets through an SVG goo filter.
- Idle bob on staggered beats. Everything is off with reduced motion.

## Season 1 player: over-the-shoulder POV

- Photo: AI-generated with vidIQ image generation (2 versions, 24 credits, founder-approved), prompted
  with a flat chroma-green phone screen. Source kept in `higgsfield/raw/pov-tub.jpg` (alt: `pov-tub-alt.jpg`).
- Magnific is not connected, so it was **not** used. Detail pass: Real-ESRGAN x4plus (BSD-3,
  github.com/xinntao/Real-ESRGAN) run locally via spandrel, brought to 2x and blended 70 %.
- `python3 scripts/build-pov-player.py higgsfield/raw/pov-tub.jpg` finds the green screen's four
  corners, paints the screen dark, exports `img/pov-tub-{960,1600,2400}` and `img/pov-tub.json`.
  Paste the JSON into `data-quad` in `src/partials/episodes.html` when the photo changes.
- `assets/js/eps-pov.js` sizes the photo around the player and warps the live player onto the phone
  with a CSS `matrix3d` homography, so every button stays clickable. The scene is labelled
  "AI-generated scene" on the page.
- Auto-enlarge: when the visitor starts an episode, `eps-pov.js` dollies the camera in on the phone
  (about 2x on desktop, to nearly full width on phones) and eases back out after a pause. The muted
  autoplay preview keeps the wide shot. Reduced motion jumps without the dolly.

### In-water POV (v2)

The founder asked for the hands to belong to someone lying in the tub. Two new
in-water versions were generated with vidIQ image generation (24 credits,
approved). Version 1 was chosen: a cream and pale-blue bathroom, with wet,
sudsy forearms rising out of the foam. It is kept at `higgsfield/raw/pov-tub-water.jpg`,
and the alternative at `pov-tub-water-alt.jpg`. It was processed with the same local
`scripts/build-pov-player.py` pass (Real-ESRGAN x4plus, not Magnific). The screen
quad is now `[[46.143,32.595],[61.743,32.335],[61.572,46.094],[45.703,45.703]]`.
The earlier robe photo stays at `higgsfield/raw/pov-tub.jpg`.

### Player docked in the hero bath

The Season 1 player now lives in the hero tub; the in-tub POV photo scene is gone.
- `scripts/build-hero-bubble.py` no longer draws a phone in the foam. It leaves a foam nest and
  prints the nest position. Set `HERO_DRAWN_PHONE=1` to bring back the old drawn phone.
- `scripts/build-dock-foam.py` (numpy, local, free) renders `dock-foam.webp`, a foam bank that hugs
  the resting player's bottom edge.
- `src/partials/player.html` holds the live player and is included in the hero. `episodes.js` still
  runs it; the Season 1 section keeps the copy and the episode list.
- `assets/js/eps-dock.js` keeps the player propped in the foam (it follows the bobbing tub through
  the `.cx-dock-at` nest). Tapping it, pressing play, choosing an episode or "Watch the free clip"
  expands it into a full-size player over a dimmed backdrop. Close, Esc or the backdrop sends it
  back into the tub, and sound pauses when it does.
- The POV photos stay in `higgsfield/raw/` (`pov-tub-water.jpg` and the others) but are no longer published.

### Hands holding the player (free, local)

The founder asked for a real person holding the screen in the hero tub. No credits were spent.
`scripts/build-hero-hands.py` cuts the wet hands and the phone out of the in-water POV photo
(`higgsfield/raw/pov-tub-water.jpg`, AI-generated with vidIQ):
- rembg's open-source `u2net_human_seg` model finds the hands.
- A YCbCr skin test, kept only where it connects to the hands, grows the mask out to the forearms.
- The green screen becomes transparent and green spill is removed.
- The forearms fade into the foam.
- Output: `hero-hands-{520,900}.webp` and `hero-hands.json`, which holds the screen corners.

In the hero, `eps-dock.js` lays the live player onto that screen under the hands layer, so the
thumbs sit over the picture. The hands follow the tub's bob and sway toward the pointer. Pressing
play lifts the player out to actual size while the hands sink back into the foam.

## Tub finish: light-blue matte marble (free, local)

`scripts/tub_marble.py` re-surfaces the exposed outer wall of the clawfoot tub before the foam is stamped
(`scripts/build-hero-bubble.py` calls it by default; `HERO_TUB_FINISH=enamel` keeps the original cream enamel).
It keeps the render's form shading but flattens glossy highlights (matte), fills the wall with a light warm blue
from the site palette (`--color-sun` family), and draws turbulence-warped fbm marble veins in deeper blue plus
thin white quartz veins. The gold claw feet are masked out (saturated warm pixels, closed and hole-filled) and
only the main wall component is recoloured, so floor shadows under the feet stay clear. numpy + scipy only.

## Live on bathtubceos.com (WordPress.com Personal, monthly)

Installed by MCP: theme `bathtub-ceos` (active), WooCommerce, `bathtub-ceos-core` 0.3.1 (active).
WP-CLI is not reachable from the build sandbox, so 0.3.1 adds one-click **Store setup** buttons on
wp-admin → BATHTUB CEOs (same code as `wp bathtub setup` / `wp bathtub import`, via `BC_Setup`).
All launch switches stay off until the founder turns them on there (audit-logged): public visitors see the
coming-soon page; products import as drafts, never "in stock"; payments off.

### 2026-12-18 launch (core 0.3.2)

The founder asked in chat for the setup to be done for them. `BC_Bootstrap` ran once via WP-Cron as the
founder account: pages created, 18 products imported as drafts, **Pre-release showcase** on (new switch: the
public can browse drafts labelled Pre-release, nothing purchasable or shown in stock), **Site public** on. It is
logged as `bootstrap.completed` in the audit log. Product approval was deliberately NOT automated: its checklist
attests supplier confirmation and marks stock, which is not true yet. Ordering and payments stay off.
