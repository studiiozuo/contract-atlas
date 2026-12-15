import "server-only";
// Live updates. The dashboard always polls /api/live (works with every driver). When Supabase is
// configured with a public anon key, the server also sends a Realtime *Broadcast* ping so open
// dashboards refresh immediately. The ping carries no data — only "something changed".

export const REALTIME_CHANNEL = "studio-live";

let last = 0;
export async function broadcastChange(kind: string) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return;
  if (Date.now() - last < 1500) return; // coalesce bursts
  last = Date.now();
  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: key, authorization: `Bearer ${key}` },
      body: JSON.stringify({ messages: [{ topic: REALTIME_CHANNEL, event: "change", payload: { kind, at: Date.now() } }] }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    /* best effort; polling still covers it */
  }
}
