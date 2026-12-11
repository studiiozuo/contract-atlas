# Video Service HTTP Contract (v1)

Python FastAPI service that does all media work with local FFmpeg/FFprobe. The Next.js
app (`src/lib/video/client.ts`) is its only caller. JSON in, JSON out.

## Common rules

- Auth: if env `VIDEO_SERVICE_TOKEN` is set, every request except `GET /health` must carry
  header `X-Video-Token: <token>`; otherwise 401 `{"error":"unauthorized"}`.
- Files are addressed by **keys**: POSIX relative paths under env `MEDIA_ROOT`
  (default `./.media`). A key that is absolute, contains `..`, or resolves outside
  `MEDIA_ROOT` → 400 `{"error":"invalid_key"}`. Missing input file → 404 `{"error":"not_found"}`.
  Output parent directories are created.
- Errors: `{"error": "<code>", "detail": "<human text>"}` with the status code given below.
- Every FFmpeg invocation uses a list argv (never a shell string) and a timeout
  (env `FFMPEG_TIMEOUT_SECONDS`, default 900) → 504 `{"error":"timeout"}`.
- Times are seconds (float). Captions use absolute source-timeline times; the service
  rebases them to clip time (`t - start`) and drops/clips cues outside `[start,end]`.

## GET /health
`{"ok":true,"version":"1","ffmpeg":"6.1.1"|null,"ffprobe":true,"faster_whisper":bool,"opencv":bool,"scenedetect":bool,"face_detection":bool,"media_root":"/abs/path"}`

## POST /probe  `{"key": str}`
200 `{"duration":float,"width":int,"height":int,"fps":float,"video_codec":str,"audio_codec":str|null,"has_audio":bool,"size_bytes":int,"format":str}`
422 `{"error":"invalid_video"}` when ffprobe fails or there is no video stream.

## POST /transcribe  `{"key": str, "model": "tiny"|"base"|"small"|"medium"|"large-v3" = "base", "language": str|null}`
Uses faster-whisper (word timestamps on) when importable and the model loads.
200 `{"engine":"faster-whisper","model":str,"language":str,"duration":float,"segments":[{"start","end","text","speaker":null,"words":[{"start","end","word","probability"}]}]}`
501 `{"error":"transcription_unavailable","detail":...}` when faster-whisper is not installed or the model cannot be loaded (e.g. no network to download weights). Never fabricate text.

## POST /analyze  `{"key": str, "scene_threshold": float = 0.35, "silence_db": float = -35, "silence_min": float = 0.6}`
200 `{"scenes":[float,...],"silences":[{"start","end"}],"loudness":{"mean_db":float|null,"max_db":float|null},"scene_engine":"ffmpeg"|"pyscenedetect"}`
Scenes via ffmpeg `select='gt(scene,T)',showinfo` (or PySceneDetect if installed); silences via `silencedetect`; loudness via `volumedetect`. Missing audio → empty silences and null loudness.

## POST /render
```json
{
  "source_key": "org/x/sources/a.mp4",
  "output_key": "org/x/renders/r1.mp4",
  "thumbnail_key": "org/x/renders/r1.jpg",
  "start": 12.0, "end": 41.5,
  "width": 1080, "height": 1920,
  "crop": {"mode": "blur"|"center"|"face"|"manual", "x_center": 0.5, "zoom": 1.0},
  "captions": [{"start": 12.2, "end": 14.0, "text": "This changed everything", "emphasis": ["everything"]}],
  "style": {"preset": "bold"|"karaoke"|"minimal"|"podcast"|"gaming", "font": "Inter", "primary_color": "#F4F7FA", "highlight_color": "#39F5AC", "font_size": 64, "position": "lower"|"middle"},
  "hook_text": "optional, shown first 3s at top",
  "cta_text": "optional, shown last 3s",
  "normalize_audio": true,
  "safe_zone": {"top": 0.10, "bottom": 0.20}
}
```
- Output: H.264 (libx264, yuv420p, `-movflags +faststart`), AAC 128k, exactly `width`x`height`, duration `end-start` (±0.1s). If the source has no audio, output has no audio.
- crop modes: `center` = scale to cover and crop centered (x_center shifts crop window, 0..1); `blur` = blurred cover-scaled background + contained foreground; `face` = sample frames with OpenCV face detection to choose `x_center` (falls back to `center` when unavailable, report `crop_mode_used`); `manual` = use x_center/zoom.
- Captions are written to a temporary `.ass` file (preset styles; emphasis words colored with `highlight_color`; text kept inside safe zone: bottom margin ≥ `safe_zone.bottom*height`) and burned with the `ass`/`subtitles` filter. Escape ASS special chars (`{`,`}`,`\`) in caption text.
- `normalize_audio` → `loudnorm=I=-14:TP=-1.5:LRA=11`.
- Thumbnail: JPEG frame at ~1/3 of clip duration, same WxH.
200 `{"ok":true,"output_key","thumbnail_key","duration","width","height","size_bytes","crop_mode_used","sha256","ffmpeg_seconds"}`
422 `{"error":"invalid_range"}` when `end<=start`, start<0, or end > source duration+0.05.
500 `{"error":"render_failed","detail": "<last 2000 chars of stderr>"}`.

## POST /inspect  `{"key": str, "expected": {"width":1080,"height":1920,"min_duration":5,"max_duration":180}, "captions": [{"start","end","text"}] }`
(caption times here are clip-relative)
200
```json
{"width":1080,"height":1920,"duration":29.5,"has_audio":true,
 "audio":{"mean_db":-16.2,"max_db":-1.0,"clipping":false},
 "black_frames":[{"start":0,"end":0.5,"duration":0.5}],"black_ratio":0.017,
 "decode_errors":[],"integrity_ok":true,
 "average_hash":"16 hex chars (8x8 aHash of middle frame)",
 "subtitles_within_duration":true,
 "checks":{"resolution":true,"duration":true,"audio_clipping":true,"black_frames":true,"integrity":true,"subtitle_timing":true}}
```
`clipping` = max_db >= -0.1. `black_frames` check passes when black_ratio < 0.10. Integrity = full decode `ffmpeg -v error -i f -f null -` with no errors.
