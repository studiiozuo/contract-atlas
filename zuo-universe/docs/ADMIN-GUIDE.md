# Admin guide: editing the Zuo Universe

Everything on the site is editable from **WordPress admin → Zuo Universe**. No code is needed.

## Overview
Shows quick links, the number of new inquiries, every item still awaiting founder material, and an
**Import starter content** button (safe to re-run: it never overwrites existing items).

## Settings
| Tab | What you control |
|---|---|
| Identity & sections | name, primary and secondary titles, positioning line, statement, disciplines, confirmed education, public e-mail, profile links; turn each environment/section on or off (testimonials are off by default) |
| Intro & 3D environment | opening cinematic on/off, length (3–5 s), show once per session, 3D scenes on/off, quality (auto/high/medium/low/static), particle count, accent light colour |
| Production metrics & scores | calculator defaults and disclosure; show/hide numerical scores; overall assessment (86); score disclosure |
| Inquiries, privacy & services | notification recipients, notifications on/off, retention days, privacy note; optional Python service URL and anonymous analytics |

## Content types (left menu under Zuo Universe)
| Type | Shown in | Key fields |
|---|---|---|
| Series | Animation Studio | status (completed / in progress / concept / awaiting confirmation), logline, ownership, poster |
| Episodes | series pages, player | series, episode number, duration, status, video URL, captions (.vtt), poster |
| Case studies | Studio | overview, workflow, production time, direct cost, consistency method, before/after images |
| Projects | Lab, Agency | environment, problem, solution, role, stack, results, sanitised code sample |
| Agents | Lab network | category, **reality label** (real / prototype / simulated), system, purpose, inputs, outputs, integrations, connects to |
| Ventures | Venture District | tagline, URL, problem, product, customers, revenue model, development status, infrastructure, tower colour and height |
| Skills | Capability Matrix | group, score (0–100), evidence, evidence link |
| Merch | IP Gallery | collection, model (trading card / duffel bag / vinyl / custom GLB URL), colour, ownership, status |
| Timeline | Founder timeline | era, strand, **Verified** (dates show only when verified) |
| Testimonials | home (off by default) | quote, author name, author role / company, "real and permission given" checkbox |
| Inquiries | admin only | read-only details and a status (new / replied / archived / spam) |

Tick **Needs founder material** on anything not yet confirmed. It is then shown as "Awaiting founder
confirmation" and listed on the Overview.

After you change agents, regenerate the network diagram (developer task):
`cd services && python -m zuo_services workflows --seed …` or run `scripts/package-theme.sh`.

## Menus
Appearance → Menus: assigning a menu to the "Primary" location replaces the automatic environment
navigation in the header. Leave it empty to use the automatic navigation, which follows the section toggles.
The footer always lists the enabled environments and contact pathways.

## Elementor (optional)
Edit any page with Elementor and drag in the **Zuo Universe** widget, then choose a module. Without
Elementor, paste a shortcode such as `[zuo_module name="inquiry"]` into any page.
