# Design system

The Figma integration was not available in this build, so the design system lives in code
(`theme/zuo-universe/assets/css/main.css`) and is documented here. Materials: obsidian, titanium, chrome
and electric-blue light. No neon, no purple gradients, generous negative space.

## Colour tokens
| Token | Value | Use | Contrast on `--zuo-bg` |
|---|---|---|---|
| `--zuo-bg` | `#050608` | obsidian page | — |
| `--zuo-bg-2` / `--zuo-bg-3` | `#0a0c11` / `#10131a` | panels, cards | — |
| `--zuo-ti-1` | `#eef1f6` | headings, primary text | 17.9:1 |
| `--zuo-ti-2` | `#c3c8d2` | body text | 12.1:1 |
| `--zuo-ti-3` | `#9aa1ae` | secondary text | 7.8:1 |
| `--zuo-muted` | `#9198a6` | captions, meta | 7.0:1 |
| `--zuo-accent` | `#3d8bff` (admin-editable) | electric-blue light, focus, links | 6.1:1 |
| `--zuo-ok` / `--zuo-warn` / `--zuo-danger` | `#64d2a6` / `#e7b35a` / `#ff7a7a` | real system / simulated / errors | 10.9 / 10.6 / 8.0:1 |
| `--zuo-line` / `--zuo-line-strong` | titanium at 14% / 30% | hairlines, borders | non-text |
| `--zuo-chrome` | 5-stop titanium gradient | display type, primary buttons | large text ≥ 4.1:1 at darkest stop |

Ratios were measured with the WCAG relative-luminance formula; all text pairs meet AA. Reality labels
always pair colour with a text badge ("Real working system", "Simulated demonstration"), so meaning never
depends on colour alone.

## Typography (all SIL OFL, self-hosted woff2, `font-display: swap`, preloaded)
| Role | Family | Use |
|---|---|---|
| Display | Unbounded | names, environment titles, numbers |
| Body | Manrope | paragraphs, UI |
| Mono | JetBrains Mono | kickers, labels, data, the command center |

The scale is fluid with `clamp()`; the hero name is `clamp(3.1rem, 11.5vw, 10rem)`.

## Layout
`--zuo-wrap: min(1240px, 100% - 2 × clamp(20px, 4vw, 48px))`, 14 px radius, 68 px sticky header. Breakpoints: 1520 px (header
CTA hidden), 1280 px (nav indices hidden), 1060 px (drawer navigation), 960 px (command center stacks),
860 / 800 / 700 / 680 / 560 px (grids collapse to single columns).

## Components
Buttons (`.zuo-btn`: chrome primary, ghost, small) · icon toggles (`.zuo-iconbtn`, `aria-pressed`) ·
kicker (`.zuo-kicker`, mono with a rule) · cards (`.zuo-card`) · badges (status, reality) · portal list
(`.zuo-portal`) · dossier (ventures) · node panel (`role="dialog"`) · economics calculator · radar +
table · pipeline (9 stages) · timeline · custom video player (`.zuo-vp`) · before/after compare
(`.zuo-cmp`) · command center (`.zuo-cc`) · forms (`.zuo-form`, chips, honeypot) · notices.

## 3D art direction
- Centrepiece (`NeoCore`): a liquid-metal sphere displaced on the GPU by animated simplex noise (normals
  rebuilt per vertex), inside a gimbal of refractive glass rings, traced by thin HDR light orbits.
- Materials (`three/materials.ts`), physically based: liquid chrome with a thin-film iridescent sheen,
  anisotropic brushed titanium, refractive glass with chromatic dispersion and tinted absorption, and
  HDR "glow" colours (> 1.0) that are the only things the bloom pass lights up. Low tier swaps in cheap
  approximations (no transmission, no iridescence or anisotropy).
- Lighting: a procedural studio rig (`Stage.tsx`): softbox overhead, tall strip lights, an accent ring,
  front strip panels and a warm kicker, baked once into the environment map. No HDR downloads.
- Image pipeline: half-float HDR render → ambient occlusion (high) → thresholded bloom → AgX filmic tone
  mapping → vignette → light film grain. Medium skips AO; low renders straight to screen with AgX. The
  canvas is opaque (scene background = page colour) so refraction has something to refract.
- Shaders (`frontend/src/three/shaders`): particle convergence/dispersal, fading grid floor, volumetric
  beams, portal surfaces, scanline screens.
- Motion: slow drift (0.04–0.1 rad/s), gentle pointer parallax, and a 3–5 s intro. All of it stops with
  reduced motion.

## Motion rules
- Nothing blocks content: the intro overlays a fully rendered page, can be skipped (button, Esc), plays
  once per session, and is never shown with reduced motion or to deep links.
- Lenis smooth scroll and GSAP ScrollTrigger reveals are disabled with reduced motion.
- Sound is off by default; the mute state persists.
