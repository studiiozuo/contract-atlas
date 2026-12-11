// Server-Sent Events: pushes a compact live snapshot (agent states, counters, newest events/notifications)
// whenever it changes. Works with both store drivers; with Supabase, rows also go out via Realtime.
import { currentStore } from "@/lib/pw/ops";
import { agentCards, loadWorkspace } from "@/lib/pw/views";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function snapshot() {
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const cards = agentCards(w);
  return {
    env: w.env,
    globalPause: w.settings.globalPause,
    mode: w.settings.mode,
    agents: cards.map((c) => ({ id: c.agent.id, state: c.state, simulated: c.stateSimulated, task: c.currentTask?.title ?? null, level: c.agent.level, xp: c.agent.xp })),
    pendingApprovals: w.approvals.filter((a) => a.status === "pending").length,
    unread: w.notifications.filter((n) => !n.read).length,
    notifications: w.notifications.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 15),
    events: w.events.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 25),
    celebrations: {
      promotions: w.promotions.filter((p) => !p.seen),
      upgrades: w.upgrades.filter((u) => !u.seen),
    },
    queue: { queued: w.jobs.filter((j) => j.status === "queued").length, leased: w.jobs.filter((j) => j.status === "leased").length },
  };
}

export async function GET(req: Request) {
  const once = new URL(req.url).searchParams.get("once");
  if (once) return Response.json(await snapshot());
  const enc = new TextEncoder();
  let last = "";
  let timer: ReturnType<typeof setInterval> | undefined;
  const stream = new ReadableStream({
    async start(ctl) {
      const push = async () => {
        try {
          const s = JSON.stringify(await snapshot());
          if (s !== last) {
            last = s;
            ctl.enqueue(enc.encode(`data: ${s}\n\n`));
          } else ctl.enqueue(enc.encode(`: ping\n\n`));
        } catch (e) {
          ctl.enqueue(enc.encode(`event: error\ndata: ${JSON.stringify(String(e))}\n\n`));
        }
      };
      await push();
      timer = setInterval(push, 2500);
      req.signal.addEventListener("abort", () => {
        clearInterval(timer);
        try { ctl.close(); } catch { /* closed */ }
      });
    },
    cancel() { clearInterval(timer); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" } });
}
