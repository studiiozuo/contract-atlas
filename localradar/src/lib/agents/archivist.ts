"use client";
import { get, set } from "../store/store";
import { supabaseBrowser } from "../supabase/client";

/** ARCHIVIST: logs the task (Supabase when signed in) and enforces note retention. */
export async function archive(task: { scanId: string; summary: string; results: number; requests: number }): Promise<number> {
  const s = get();
  const cutoff = Date.now() - s.retentionDays * 86400_000;
  const expired = s.notes.filter((n) => Date.parse(n.at) < cutoff);
  if (expired.length) set({ notes: s.notes.filter((n) => Date.parse(n.at) >= cutoff) });
  const sb = supabaseBrowser();
  if (sb && s.user) {
    const { data } = await sb
      .from("agent_tasks")
      .insert({ user_id: s.user.id, agent: "commander", kind: "scan", status: "completed", input: { params: s.params, mode: s.mode }, result: { summary: task.summary, results: task.results, requests: task.requests }, external_id: task.scanId })
      .select("id")
      .single();
    if (data?.id) {
      const events = s.log.slice(0, 40).map((l) => ({ user_id: s.user!.id, task_id: data.id, agent: l.agent, level: l.level, message: l.text, created_at: new Date(l.at).toISOString() }));
      await sb.from("agent_events").insert(events);
    }
    await sb.from("search_sessions").insert({ user_id: s.user.id, location_label: s.params.locationLabel, center_lat: s.params.center.lat, center_lng: s.params.center.lng, radius_miles: s.params.radiusMiles, category_ids: s.params.categoryIds, custom_keywords: s.params.customKeywords, result_count: task.results, request_count: task.requests, mode: s.mode });
  }
  return expired.length;
}
