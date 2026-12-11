# PixelSpun Clipping Workforce

**TURN CONTENT INTO CAPITAL.**

An AI media workforce for **legitimate, authorized** clipping campaigns (Whop Content Rewards and similar). It runs the whole loop:

campaign import → qualification → rights/compliance → source upload → transcription → viral-moment analysis → automated 9:16 editing → QA → **human approval** → manual distribution → rewards submission → revenue reconciliation → optimization

You control it from a responsive PWA (iPhone and MacBook). Every screen reads and writes the real backend. Nothing is simulated except the Virtual Office **demo mode**, which is labelled as simulation everywhere it appears.

> **Honesty rules built into the product.** Revenue means recorded received payouts only; estimates are labelled "prediction / not cash". Nothing is published without a signed human approval of the exact render. Paid API spending defaults to **$0** and needs owner authorization. Integrations that have no supported API (Whop/Content Rewards, TikTok/Instagram publishing) are marked **UNSUPPORTED** and run in documented manual mode. See [MCP_INTEGRATIONS.md](MCP_INTEGRATIONS.md).

## Quick start (local, no external services)

```bash
cd pixelspun
npm install
pip install -r video-service/requirements.txt          # FastAPI + OpenCV; FFmpeg must be on PATH
(cd video-service && MEDIA_ROOT=../.media uvicorn app.main:app --port 8000) &
npm run dev                                              # http://localhost:3100
CRON_SECRET=dev-secret-change-me npm run worker          # optional: continuous queue processing
```

With no `DATABASE_URL`, data goes to a local JSON store (`.data/`). That's fine for development. Production uses Postgres (Supabase): see [DEPLOYMENT.md](DEPLOYMENT.md). Without the worker, use **Run cycle** in the UI to advance the queue.

### First run

1. **Sign up.** This creates your organization and its 12 agents.
2. **Campaign Radar → Import campaign.** Paste the official terms. Record explicit clipping/source permission evidence.
3. Run cycles. Penny qualifies the campaign and Lex checks compliance. Then press **ACTIVATE**. Activation is refused unless both pass, or a human resolves the compliance review.
4. **Production Studio → Import source video**, with rights attestation. Iris probes and transcribes it, and Vee proposes moments.
   - Without faster-whisper, transcription is **blocked**, not faked. Upload an SRT, VTT or plain-text transcript instead.
5. **Create the clip, then render it.** Cut renders 1080×1920 with captions; Qin runs quality control; the clip enters the **Approval Queue**.
6. **Approve** (an HMAC-signed record). Then **Distribution**: download the clip, publish it manually, and register the URL. Record metrics and the submission.
7. When the campaign approves or pays, mark the submission approved and **record the received payout** in the Revenue Center. Only this moves revenue and office levels.

## Scripts

| Command | What |
|---|---|
| `npm run dev` / `build` / `start` | Next.js app on port 3100 |
| `npm run worker` | queue worker (calls `/api/cron/tick`; needs `CRON_SECRET`, `APP_URL`) |
| `npm run lint` / `typecheck` | ESLint / TypeScript |
| `npm test` | unit and integration tests; starts the real video service and FFmpeg |
| `npm run test:db` | throwaway Postgres 16: migrations (×2, idempotent), RLS isolation, full pipeline on Postgres |
| `npm run test:e2e` | Playwright acceptance flow against the built app and video service |
| `cd video-service && pytest` | video-service tests (real FFmpeg) |

## Docs

- [ARCHITECTURE.md](ARCHITECTURE.md): components, data model, queue, pipeline
- [AGENT_DEFINITIONS.md](AGENT_DEFINITIONS.md): the 12 agents
- [MCP_INTEGRATIONS.md](MCP_INTEGRATIONS.md): capability matrix (what's real, what's manual)
- [SECURITY.md](SECURITY.md): threat model and controls
- [DEPLOYMENT.md](DEPLOYMENT.md): Supabase, Docker and Vercel setup
- [PROGRESS.md](PROGRESS.md): completed work, blockers and next tasks
- [video-service/CONTRACT.md](video-service/CONTRACT.md): video service HTTP contract
