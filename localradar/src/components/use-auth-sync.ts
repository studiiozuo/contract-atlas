"use client";
/**
 * Keeps the signed-in user's private workspace (saved place IDs, notes, campaigns,
 * preferences) in Supabase. Only Google place IDs + the user's own data are stored —
 * never Google business content. Demo records stay local so they can't mix with live data.
 */
import { useEffect } from "react";
import { toast } from "sonner";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase/client";
import { get, set, useStore, type AppState, type Note, type SavedRef } from "@/lib/store/store";
import type { Campaign } from "@/lib/scoring";
import type { Contact } from "@/lib/types";

type RefRow = { place_id: string; stage: SavedRef["stage"]; favorite: boolean; label: string | null; saved_at: string; updated_at: string; contacted_at: string | null };
type NoteRow = { id: string; place_id: string; body: string; created_at: string };
type ContactRow = { place_id: string; owner_name: string | null; email: string | null; updated_at: string };
type CampaignRow = { id: string; name: string; category_ids: string[]; radius_miles: number | null; require_no_website: boolean; require_phone: boolean; min_rating: number; notes: string; created_at: string };

async function pull(sb: SupabaseClient, userId: string) {
  const [refs, notes, camps, members, prefs, contacts] = await Promise.all([
    sb.from("saved_place_references").select("place_id,stage,favorite,label,saved_at,updated_at,contacted_at"),
    sb.from("user_business_notes").select("id,place_id,body,created_at"),
    sb.from("campaigns").select("id,name,category_ids,radius_miles,require_no_website,require_phone,min_rating,notes,created_at"),
    sb.from("campaign_members").select("campaign_id,place_id"),
    sb.from("search_preferences").select("params,filters,sort,saved_searches").eq("user_id", userId).maybeSingle(),
    sb.from("user_business_contacts").select("place_id,owner_name,email,updated_at"),
  ]);
  const err = refs.error ?? notes.error ?? camps.error ?? members.error ?? prefs.error ?? contacts.error;
  if (err) throw err;
  const s = get();
  const memberMap = new Map<string, string[]>();
  for (const m of (members.data ?? []) as { campaign_id: string; place_id: string }[]) memberMap.set(m.place_id, [...(memberMap.get(m.place_id) ?? []), m.campaign_id]);
  const mergedRefs: Record<string, SavedRef> = { ...s.refs };
  for (const r of (refs.data ?? []) as RefRow[]) {
    const local = mergedRefs[r.place_id];
    if (local && local.updatedAt > r.updated_at) continue;
    mergedRefs[r.place_id] = { placeId: r.place_id, source: "google", stage: r.stage, favorite: r.favorite, label: r.label ?? undefined, savedAt: r.saved_at, updatedAt: r.updated_at, contactedAt: r.contacted_at ?? undefined, campaignIds: memberMap.get(r.place_id) ?? [] };
  }
  const noteIds = new Set(s.notes.map((n) => n.id));
  const mergedNotes: Note[] = [...s.notes, ...((notes.data ?? []) as NoteRow[]).filter((n) => !noteIds.has(n.id)).map((n) => ({ id: n.id, placeId: n.place_id, text: n.body, at: n.created_at }))];
  const mergedContacts: Record<string, Contact> = { ...s.contacts };
  for (const c of (contacts.data ?? []) as ContactRow[]) {
    const local = mergedContacts[c.place_id];
    if (local && local.updatedAt > c.updated_at) continue;
    mergedContacts[c.place_id] = { placeId: c.place_id, ownerName: c.owner_name ?? undefined, email: c.email ?? undefined, updatedAt: c.updated_at };
  }
  const campIds = new Set(s.campaigns.map((c) => c.id));
  const mergedCamps: Campaign[] = [
    ...s.campaigns,
    ...((camps.data ?? []) as CampaignRow[])
      .filter((c) => !campIds.has(c.id))
      .map((c) => ({ id: c.id, name: c.name, categoryIds: c.category_ids, radiusMiles: c.radius_miles, requireNoWebsite: c.require_no_website, requirePhone: c.require_phone, minRating: c.min_rating, notes: c.notes, createdAt: c.created_at })),
  ];
  const p = prefs.data as { saved_searches: AppState["savedSearches"] | null } | null;
  set({ refs: mergedRefs, notes: mergedNotes, contacts: mergedContacts, campaigns: mergedCamps, ...(p?.saved_searches && !s.savedSearches.length ? { savedSearches: p.saved_searches } : {}) });
}

async function push(sb: SupabaseClient, userId: string) {
  const s = get();
  const refs = Object.values(s.refs).filter((r) => r.source === "google");
  const ops = [
    refs.length &&
      sb.from("saved_place_references").upsert(
        refs.map((r) => ({ user_id: userId, place_id: r.placeId, stage: r.stage, favorite: r.favorite, label: r.label ?? null, saved_at: r.savedAt, updated_at: r.updatedAt, contacted_at: r.contactedAt ?? null })),
        { onConflict: "user_id,place_id" },
      ),
    s.campaigns.length &&
      sb.from("campaigns").upsert(
        s.campaigns.map((c) => ({ id: c.id, user_id: userId, name: c.name, category_ids: c.categoryIds, radius_miles: c.radiusMiles, require_no_website: c.requireNoWebsite, require_phone: c.requirePhone, min_rating: c.minRating, notes: c.notes, created_at: c.createdAt })),
      ),
    s.notes.some((n) => !n.placeId.startsWith("demo-")) &&
      sb.from("user_business_notes").upsert(s.notes.filter((n) => !n.placeId.startsWith("demo-")).map((n) => ({ id: n.id, user_id: userId, place_id: n.placeId, body: n.text, created_at: n.at }))),
    sb.from("search_preferences").upsert({ user_id: userId, params: s.params, filters: s.filters, sort: s.sort, saved_searches: s.savedSearches, updated_at: new Date().toISOString() }),
  ].filter(Boolean) as PromiseLike<{ error: unknown }>[];
  const results = await Promise.all(ops);
  // campaign membership is derived from refs; rewrite this user's rows (campaigns must exist first)
  const members = refs.flatMap((r) => r.campaignIds.filter((id) => s.campaigns.some((c) => c.id === id)).map((campaign_id) => ({ user_id: userId, campaign_id, place_id: r.placeId })));
  const del = await sb.from("campaign_members").delete().eq("user_id", userId);
  const ins = members.length ? await sb.from("campaign_members").insert(members) : { error: null };
  // Contacts: same rewrite, so one removed here is removed there too. Demo contacts stay local.
  const contacts = Object.values(s.contacts).filter((c) => !c.placeId.startsWith("demo-"));
  const cdel = await sb.from("user_business_contacts").delete().eq("user_id", userId);
  const cins = contacts.length
    ? await sb.from("user_business_contacts").insert(contacts.map((c) => ({ user_id: userId, place_id: c.placeId, owner_name: c.ownerName ?? null, email: c.email ?? null, updated_at: c.updatedAt })))
    : { error: null };
  const err = results.find((r) => r.error)?.error ?? del.error ?? ins.error ?? cdel.error ?? cins.error;
  if (err) throw err;
}

export function useAuthSync() {
  const userId = useStore((s) => s.user?.id);
  useEffect(() => {
    const sb = supabaseBrowser();
    if (!sb) return;
    void sb.auth.getUser().then(({ data }) => set({ user: data.user ? { id: data.user.id, email: data.user.email } : null }));
    const { data } = sb.auth.onAuthStateChange((_e, session) => {
      const u = session?.user;
      set({ user: u ? { id: u.id, email: u.email } : null });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const sb = supabaseBrowser();
    if (!sb || !userId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ready = false;
    pull(sb, userId)
      .then(() => push(sb, userId))
      .then(() => {
        ready = true;
      })
      .catch((e: { message?: string }) => toast.error(`Sync failed: ${e.message ?? "unknown error"}. Your data is still saved in this browser.`));
    const unsub = useStore.subscribe((s, prev) => {
      if (!ready) return;
      if (s.refs === prev.refs && s.notes === prev.notes && s.contacts === prev.contacts && s.campaigns === prev.campaigns && s.savedSearches === prev.savedSearches && s.params === prev.params && s.filters === prev.filters) return;
      clearTimeout(timer);
      timer = setTimeout(() => push(sb, userId).catch(() => toast.error("Sync failed — changes kept locally.")), 1500);
    });
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [userId]);
}
