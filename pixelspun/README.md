# PixelSpun Music Video Command Center

Turn a finished Suno song into a beat-synchronised music video and release kit for **$0 in generation spend**, controlled from a WordPress dashboard on your iPhone.

```
 iPhone / browser ──► WordPress (pixelspun.com) ──server-side proxy──► PixelSpun worker (FastAPI + Python + FFmpeg)
   PIXELSPUN COMMAND CENTER     plugin: auth, capability check,           8 agents · SQLite task queue · provider router
   5 tabs, live SSE             nonce, API token never sent to browser    ComfyUI / Pollinations / local diffusion / procedural
```

## What you do
1. **Studio** → drop the song (or an authorized Suno download URL), pick an aesthetic, tap **Generate Music Video** (or **Generate Entire Album**).
2. **Production** → watch the 8 agents work. You can edit scene prompts, regenerate, replace or reorder scenes, and pause, resume or retry.
3. **Video Library** → preview, download and **Approve**.
4. **Distribution** → publish to authorized platforms, or download the ready-to-upload package.

## Pipeline (persistent state machine)
`IMPORTED → ANALYZING → CREATIVE_DIRECTION → STORYBOARD → CHARACTER_GENERATION → SCENE_GENERATION → EDITING → QUALITY_CONTROL → READY_FOR_APPROVAL → PUBLISHING → PUBLISHED`

Every transition is a row in SQLite plus an event streamed to the dashboard over Server-Sent Events. Progress is computed from the stage, the completed scenes and the rendered clips. There are no timers. Tasks survive restarts: running tasks are re-queued on boot, and rendered scene clips are checkpointed, so a regenerated scene only re-renders that clip.

| # | Agent | What it actually does |
|---|---|---|
| 01 | Suno Import | MP3/WAV/M4A/FLAC upload or `https://*.suno.ai` download; ffprobe metadata, embedded cover art, lyrics tags; SHA-256 duplicate detection; commercial-use declaration |
| 02 | Music Intelligence | librosa: BPM, key, beats, downbeats (low-band phase), bass hits, energy curve, sections (agglomerative chroma+MFCC, repetition grouping → verse/chorus/bridge/intro/outro/instrumental **estimates**), vocal intensity proxy, emotion; faster-whisper lyrics with word timestamps; manual lyrics aligned to Whisper timing |
| 03 | Creative Director | Rule-based treatment from your brief + lyrics + section map: concept, acts, original characters (persisted per artist, reused across videos/albums), wardrobe, locations, palette, lighting, camera language. Optional: supply a richer treatment written in Claude Code via `PUT /api/projects/{id}/treatment` |
| 04 | Storyboard | 3–6 s scenes cut on downbeats and section boundaries; each scene has timestamps, lyrics, character, location, camera and character movement, image/video/negative prompts, transition, provider and references. Reuses about a third of stills as cut-ins to save quota |
| 05 | Visual Production | Character reference sheets first, then scenes; fixed per-character seeds and identical identity tokens; prompt+seed asset cache; zero-cost router (below) |
| 06 | Video Editor | FFmpeg: zoompan camera moves, speed-ramped easing, pseudo-parallax, bass-hit zoom punches + light pulses, baked transitions (flash/dip/glitch/zoom punch), colour grade, vignette, ASS animated typography (titles, lyric captions, credits, branding), original audio. Frame-exact to song length |
| 07 | Quality Control | Measured on the rendered file: duration Δ, frame count, audio correlation with the original, cuts-on-beat %, pacing, black/frozen detection, codec compliance, AI coverage, continuity proxy, act order. Subjective items (faces, watermarks, taste) are listed for human review and **not scored**. Auto-regenerates fallback scenes once if an AI provider is up |
| 08 | Distribution | Titles, descriptions, hashtags, SEO keywords, AI disclosures; approval gate; YouTube Data API v3 resumable upload (OAuth, `containsSyntheticMedia`); WordPress media-library sideload via the plugin; TikTok/Instagram/Facebook → ready-to-upload package (their APIs need app review); duplicate prevention by job and file hash |

**Exports**: 1920×1080 master · 1080×1920 vertical · 1080×1080 square · 3×15 s + 3×30 s vertical clips · 60 s highlight · 1280×720 thumbnail · `lyrics.srt` · release-package zip · album trailer (album mode).

## Zero-cost generation router
Before **every** request the gate checks: emergency stop off · provider enabled · provider healthy (cached health check that never spends quota) · no payment required · within the project's max spend (default $0) · within daily limit · license flag. Every request is logged in `generation_jobs` with its gate report and `cost_usd`, including refusals.

| Provider | Status in this build | Notes |
|---|---|---|
| ComfyUI (self-hosted GPU) | needs a GPU worker | FLUX-schnell / SDXL; same box can run Wan 2.x / LTX-Video for native video (adapter target) |
| Pollinations.ai keyless | **works but rate-limited**: 1 image / 45 s per network | 402 `FREE_LIMIT` is treated as a rate limit with a cooldown circuit breaker; any other 402 = refused. Anonymous tier serves NVIDIA **Sana**: review its license before commercial release |
| Local diffusers (worker CPU/GPU) | **verified working** | `IDKiro/sdxs-512-0.9` (OpenRAIL++), 1 step, ~2.4 s/image on 4 CPU cores. Draft-tier quality |
| Hugging Face Inference | disabled by default | needs `HF_TOKEN`; monthly free credits; 402 → refused |
| Procedural plates | always available | **not AI**: labelled `fallback` everywhere, counted against QC "AI coverage" |
| Higgsfield / vidIQ (MCP) | catalog only | Higgsfield: 0.25 credits, 0 free gens → not eligible. vidIQ: spends plan credits → requires approval |
| OpenArt / Magnific | not connected | no MCP server or key in your stack |

The output is **AI stills animated with motion graphics**, not native AI video, and the dashboard, QC report, credits and disclosures all say so.

## Run locally
```bash
cd backend
pip install -r requirements.txt            # + requirements-local-ai.txt for local diffusion
export PIXELSPUN_API_TOKEN=dev-token PIXELSPUN_DATA=$HOME/pixelspun-data
uvicorn pixelspun.api:app --port 8787      # embedded worker starts automatically
python -m pytest -q tests                  # 6 tests, ~3.5 min (offline mode, full render)
```
WordPress: zip `wordpress-plugin/pixelspun-command-center` (`scripts/package_plugin.sh`), install, then go to **Settings → PixelSpun** and set the worker URL and token. Put `[pixelspun_command_center]` on a **private** page.

See `docs/DEPLOYMENT.md` for production and `docs/STATUS.md` for what is verified, what needs your authorization, and what is blocked by compute.
