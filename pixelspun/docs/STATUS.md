# Status: what works, what needs your authorization, what needs compute

Verified 2026-12-16 in a 4-core CPU container (no GPU), $0 spent.

## Operational (tested end to end)
| Feature | Evidence |
|---|---|
| Upload from iPhone through the WordPress plugin proxy (multipart, progress bar) | Playwright, iPhone 14 Pro emulation → project created, production started |
| Suno import: metadata, cover art, lyrics tags, SHA-256 duplicate block | pytest (re-upload returns the existing project, flagged duplicate) |
| Music intelligence: BPM, key, beats, downbeats, bass hits, sections, energy | live run: 95.7 BPM, A minor, 64 beats |
| Whisper lyric transcription + timestamps (faster-whisper `base`, CPU) | live run: 6 lyric lines; earlier test transcribed speech-over-beat word-perfect |
| Creative direction, 12 aesthetic presets + blends, persistent original characters | live run: 3 characters with fixed seeds, character sheets generated first |
| Storyboard, 3–6 s scenes cut on beats/downbeats | live run: 8 scenes 4.97–5.96 s, 100% of cuts on a detected beat |
| **Free AI images on the worker** (SDXS-512, OpenRAIL++), zero-cost gate on every request | live run: 10/10 images by `local_diffusers`, `cost_usd` sum = 0; 19 refusals logged with gate reports |
| Pollinations rate-limit circuit breaker, payment-demand refusal | pytest + live (`rate_limited`, fell through to local model) |
| Editing: camera moves, bass punches, transitions, grade, animated titles, lyric captions, credits | live run master 1920×1080, 41.000 s = song length, 1230/1230 frames |
| All exports: 16:9, 9:16, 1:1, 3×15 s, 3×30 s, 60 s highlight*, thumbnail, SRT, release zip | live run: 12 deliverables |
| QC on the rendered file (no invented scores) | live run 100/100 on measured checks; 3 subjective items flagged for your review |
| Scene edit, regenerate, replace, reorder, re-render; pause/resume/cancel/retry; restart persistence | pytest |
| Emergency stop (blocks generation, project shows waiting for compute) | pytest |
| Approval gate | UI: publish before approval → 403 |
| Publish to WordPress media library | UI: 20 MB master sideloaded, job `published`, duplicate re-publish prevented (pytest) |
| Manual release package for every platform | pytest + UI |
| Album mode (5–30 songs) + album trailer | code path + API; not run with a real 5-song album in this session |
| Live progress over SSE on iPhone | UI shows "Live", stages update without reload |

*The 60 s highlight is capped at the song length for songs shorter than 60 s.

## Requires your authorization (not done by me)
| Item | What you do |
|---|---|
| Install on pixelspun.com | Upload the plugin zip and set the worker URL and token. I did not touch the live site |
| Worker host + HTTPS | Run `install.sh` on a machine you control and add a Cloudflare Tunnel or Caddy (docs/DEPLOYMENT.md) |
| YouTube / Shorts upload | Google Cloud OAuth client → authorize in Distribution. Unverified apps upload private only |
| TikTok, Instagram Reels, Facebook Reels | Developer apps + platform review. Until then the dashboard produces ready-to-upload packages |
| Hugging Face free credits | `HF_TOKEN`, then enable in AI Resources |
| Higgsfield / vidIQ generation | Higgsfield has 0 free generations (0.25 credits), so it is not eligible. vidIQ spends plan credits and needs your explicit yes. Both are catalog-only |
| Sana (Pollinations) for commercial release | Review its license or disable Pollinations |
| Suno URL import | Only works for links you are authorized to download. No scraping |

## Blocked by compute
| Item | Why |
|---|---|
| Native AI video (Wan 2.x, LTX-Video, AnimateDiff) | needs a 12–24 GB GPU. The current output is **AI stills + motion graphics** and is labelled that way |
| Lip sync | needs a GPU. The status shows "not available" |
| High-fidelity stills (FLUX/SDXL via ComfyUI) | needs a GPU. CPU SDXS images are draft quality: inconsistent faces and soft detail |
| Pollinations from shared cloud IPs | 1 image / 45 s per network, and each rejected request resets the window. Works from your own IP (~80 images/hour) |
| Character identity consistency | text-only generation; a ComfyUI IP-Adapter/LoRA workflow on a GPU would fix it |
