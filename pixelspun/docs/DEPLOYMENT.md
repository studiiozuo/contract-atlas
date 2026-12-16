# Deployment

PixelSpun has two halves:

| Part | Runs on | Why |
|---|---|---|
| **WordPress plugin** `pixelspun-command-center` | your existing site (pixelspun.com, WordPress.com Atomic) | UI, login and capability check; holds the worker token server-side |
| **Worker** (FastAPI + FFmpeg + agents) | any Linux box you control: a home PC, a VPS, a GPU box, a Colab/Kaggle session | WordPress hosting cannot run FFmpeg, librosa or diffusion |

The browser only ever talks to WordPress. WordPress proxies `/wp-json/pixelspun/v1/api/*` to the worker with the Bearer token. Media and live-progress URLs are HMAC-signed and expire after 6 h.

## 1. Worker
Ubuntu 22.04+/Debian 12, at least 4 cores, 8 GB RAM, and 20 GB of disk per ~20 videos.

```bash
git clone <this repo> && cd contract-atlas/pixelspun
sudo bash scripts/install.sh               # ffmpeg, venv, deps, systemd unit, /etc/pixelspun/pixelspun.env with a random token
sudo bash scripts/install.sh --local-ai    # optional: torch + diffusers for free local image generation (~3 GB)
sudo systemctl status pixelspun
```
Edit `/etc/pixelspun/pixelspun.env` (see `.env.example`):
- `PIXELSPUN_PUBLIC_URL`: the HTTPS URL WordPress uses to reach the worker. Signed media links are built from it, **and it must equal the "Worker URL" setting in WordPress**.
- `PIXELSPUN_CORS_ORIGINS=https://pixelspun.com`
- `PIXELSPUN_WHISPER_MODEL=base` (`small` is more accurate on rap, about 3× slower on CPU)
- `PIXELSPUN_GEN_CONCURRENCY=1` on CPU, `2–4` with a GPU
- `HF_HUB_DISABLE_XET=1` if model downloads stall behind a proxy

### Expose it over HTTPS (pick one, all free)
- **Cloudflare Tunnel**: `cloudflared tunnel --url http://127.0.0.1:8787`, or a named tunnel on `worker.pixelspun.com`. Nothing to open on the router.
- **Caddy** on a VPS: `worker.pixelspun.com { reverse_proxy 127.0.0.1:8787 }` (automatic TLS).
- **Tailscale Funnel**: `tailscale funnel 8787`.

Set the upload limit on the proxy to at least 200 MB. Cloudflare's free plan caps request bodies at 100 MB, which is fine for MP3/M4A but not for long WAVs: use MP3 or FLAC.

## 2. WordPress plugin
```bash
bash scripts/package_plugin.sh             # -> dist/pixelspun-command-center.zip
```
1. **Plugins → Add New → Upload** the zip (WordPress.com Business/Atomic allows plugin upload) and activate it.
2. **Settings → PixelSpun**: Worker URL = `PIXELSPUN_PUBLIC_URL`, API token = `PIXELSPUN_API_TOKEN` from the worker env. You can instead add `define('PIXELSPUN_API_TOKEN', '…');` to `wp-config.php`, which keeps the token out of the database.
3. Create a **Private** page with the block/shortcode `[pixelspun_command_center]` (e.g. `/command-center/`). The page renders full-screen without theme chrome. Only users with the `pixelspun_operate` capability (administrators by default) can load it or call the proxy.
4. On iPhone, open the page in Safari → Share → **Add to Home Screen**.

The plugin's proxy only forwards allowlisted API paths. The token never appears in page source (verified: `window.PIXELSPUN` contains only the REST root, nonce, user name and version).

## 3. Free AI image generation: choose what your worker can run
The router tries providers in priority order and only uses ones that pass the zero-cost gate.

| Option | Setup | Throughput | Quality |
|---|---|---|---|
| **Local SDXS** (CPU) | `install.sh --local-ai`; first run downloads ~1 GB | ~2.5 s/image on 4 cores | draft: soft details, faces inconsistent |
| **ComfyUI on your GPU** (≥8 GB VRAM) | run ComfyUI, set `PIXELSPUN_COMFYUI_URL=http://127.0.0.1:8188`; put FLUX.1-schnell (Apache-2.0) or an SDXL checkpoint in `models/` | 2–10 s/image | high |
| **Pollinations keyless** | enabled by default, needs nothing | 1 image / 45 s **per public IP** | good. Uses NVIDIA Sana: **review the license before commercial release** |
| **Hugging Face Inference** | `HF_TOKEN` + enable in AI Resources | monthly free credits, then 402 → refused | high (FLUX-schnell) |

To change the local model set `PIXELSPUN_LOCAL_MODEL`. Only use weights whose license permits your commercial use: SDXL-Turbo and SD-Turbo are **not** suitable for that.

**Native AI video** (Wan 2.x, LTX-Video, AnimateDiff) and **lip sync** need a GPU with ≥12–24 GB VRAM. They are not wired up yet: the `comfyui_video` provider is catalogued but has no workflow. Free Colab/Kaggle GPUs work for experiments. Run the worker there and expose it through a Cloudflare quick tunnel. Their terms don't allow unattended 24/7 services, so the worker is built to pause and resume, not to be kept alive.

## 4. Publishing accounts
| Platform | What you need | Status in code |
|---|---|---|
| YouTube + Shorts | Google Cloud project → enable YouTube Data API v3 → OAuth client (Web) with redirect `PIXELSPUN_PUBLIC_URL/oauth/youtube/callback` → paste the ID/secret in Distribution → authorize. **Unverified apps can only upload as private** until Google audits the app; uploads default to private anyway | implemented (resumable upload, thumbnail, `containsSyntheticMedia`) |
| WordPress media | nothing: the plugin sideloads into this site's media library | implemented, tested |
| TikTok | developer app + Content Posting API approval + audit for public posts | package only |
| Instagram Reels | Business/Creator account linked to a Facebook Page, Meta app with `instagram_content_publish` approved | package only |
| Facebook Reels | Meta app with `pages_manage_posts` approved | package only |

Until an API is approved, **Download release package** produces a zip with every format, the thumbnail, the SRT and per-platform metadata, ready for manual upload.

## 5. Operations
- Backups: copy `$PIXELSPUN_DATA/pixelspun.db` (use `sqlite3 .backup` or stop the service) plus `songs/`, `renders/` and `assets/`.
- Logs: `journalctl -u pixelspun -f`. Per-project errors also appear in **Production → Errors**.
- **Emergency stop** (AI Resources) blocks all generation requests immediately. Rendering, QC and publishing keep working.
- Restarting the service is safe: running tasks are re-queued, and finished scene clips are reused.

## 6. Local WordPress for UI testing
```bash
# WordPress + SQLite Database Integration plugin, served by PHP's built-in server
php -S 127.0.0.1:8080 -t wordpress
ln -s $PWD/wordpress-plugin/pixelspun-command-center wordpress/wp-content/plugins/
```
Activate the plugin, set the Worker URL to `http://127.0.0.1:8787`, and create the private page.

## 7. The REG A Freestyle project
`PIXELSPUN_API_TOKEN=… python scripts/seed_reg_a.py https://worker.pixelspun.com` creates the "REG A Freestyle" draft with the entrepreneur-empire brief and the Premium anime + Cinematic hip-hop + Corporate thriller blend. It waits in `awaiting_audio`. In **Studio**, enter artist "My AI rap artist", choose the draft under *Attach to draft*, upload the finished Suno file, and production starts. No music or lyrics are ever generated.
