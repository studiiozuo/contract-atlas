# Tooling used, and limitations

This is a factual record of which integrations were available while building, so nothing is claimed
that did not happen.

| Tool / integration | Status in this build | What was done instead |
|---|---|---|
| Elementor MCP | **Not available** (not connected to the session) | Optional Elementor compatibility in the theme: widget, theme locations and a shortcode for all modules |
| Figma MCP | Not available | Design system documented in code ([DESIGN-SYSTEM.md](DESIGN-SYSTEM.md)) |
| Magnific (upscaling) | Not available | No upscaled imagery; OG and screenshot images are real renders of the theme |
| GitHub / Supabase / context7 MCPs | Failed to connect (proxy) | Git over the session's normal git remote; docs read from installed packages |
| WordPress.com MCP | Connected; the account lists 11 existing sites for the founder's other ventures | **Nothing was deployed.** No site was chosen as staging without explicit authorisation. Custom themes need an Atomic (Business+) site. |
| Higgsfield (AI image/video/3D) | Connected, but uses paid credits | Not used without approval. All models are procedurally generated originals. |
| Blender | Not installed | `services/blender/build_merch.py` provided; the pure-Python GLB generator is used instead |
| Local WordPress | WordPress 7.2 + SQLite + PHP 8.3 built-in server, in `.wp/` | Used for every test and screenshot |
| Browser | Chromium (Playwright 1.63) with SwiftShader software WebGL | All FPS numbers are software-rendered: real GPUs are faster |
| Network | wordpress.org API, fontshare and gsap.com blocked; downloads.wordpress.org, GitHub raw, npm, PyPI and Google Fonts allowed | Fonts from Google Fonts (OFL). The GSAP licence page could not be fetched; see the action in ASSET-LICENSES.md |

## Known limitations
- The 3D bundle is ~1 MB minified (~270 KB gzipped), mostly three.js. It loads only on pages with a scene,
  after the content has rendered.
- The analytics rate limiter in the Python service is in-memory per process.
- The economics figures, capability scores and sample production DAG are self-reported or illustrative,
  and are labelled that way on the site.
- No real episode videos, posters or product photos were available. Every such slot shows "Awaiting
  founder confirmation" rather than generated stand-ins (see FOUNDER-MATERIALS.md).
