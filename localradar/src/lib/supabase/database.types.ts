/**
 * Hand-maintained TypeScript types for supabase/migrations/0001_localradar.sql.
 * Regenerate with: npx supabase gen types typescript --project-id <ref> > src/lib/supabase/database.types.ts
 */
import type { Filters, PipelineStage, SearchParams } from "../types";

type Ts = string;
type Uuid = string;
type Json = string | number | boolean | null | { [k: string]: Json | undefined } | Json[];

type Table<Row, Required extends keyof Row, Generated extends keyof Row = never> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required | Generated>>;
  Update: Partial<Omit<Row, Generated>>;
  Relationships: [];
};

export type AgentName = "scout" | "atlas" | "hunter" | "analyst" | "archivist" | "commander";

export type ProfileRow = { id: Uuid; display_name: string | null; created_at: Ts; updated_at: Ts };
export type SavedPlaceReferenceRow = { id: Uuid; user_id: Uuid; place_id: string; stage: PipelineStage; favorite: boolean; label: string | null; saved_at: Ts; updated_at: Ts; contacted_at: Ts | null };
export type SearchPreferencesRow = { user_id: Uuid; params: SearchParams | Json; filters: Filters | Json; sort: string | null; saved_searches: Json; updated_at: Ts };
export type SearchSessionRow = { id: Uuid; user_id: Uuid; location_label: string | null; center_lat: number; center_lng: number; radius_miles: number; category_ids: string[]; custom_keywords: string[]; result_count: number; request_count: number; mode: "live" | "demo"; created_at: Ts };
export type CampaignRow = { id: Uuid; user_id: Uuid; name: string; category_ids: string[]; radius_miles: number | null; require_no_website: boolean; require_phone: boolean; min_rating: number; notes: string; created_at: Ts };
export type CampaignMemberRow = { campaign_id: Uuid; user_id: Uuid; place_id: string; added_at: Ts };
export type UserBusinessNoteRow = { id: Uuid; user_id: Uuid; place_id: string; body: string; created_at: Ts };
export type UserBusinessContactRow = { user_id: Uuid; place_id: string; owner_name: string | null; email: string | null; updated_at: Ts };
export type AgentTaskRow = { id: Uuid; user_id: Uuid; agent: AgentName; kind: string; status: "queued" | "running" | "waiting_approval" | "completed" | "failed" | "cancelled"; input: Json; result: Json | null; external_id: string | null; created_at: Ts };
export type AgentEventRow = { id: number; user_id: Uuid; task_id: Uuid | null; agent: string; level: "info" | "warn" | "error" | "success"; message: string; created_at: Ts };
export type ApiUsageRow = { id: number; user_id: Uuid | null; sku: string; requests: number; estimated_cost: number; ok: boolean; created_at: Ts };
export type ApplicationSettingRow = { key: string; user_id: Uuid | null; value: Json; updated_at: Ts };

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, "id", "created_at">;
      saved_place_references: Table<SavedPlaceReferenceRow, "user_id" | "place_id", "id">;
      search_preferences: Table<SearchPreferencesRow, "user_id">;
      search_sessions: Table<SearchSessionRow, "user_id" | "center_lat" | "center_lng" | "radius_miles" | "mode", "id" | "created_at">;
      campaigns: Table<CampaignRow, "user_id" | "name">;
      campaign_members: Table<CampaignMemberRow, "campaign_id" | "user_id" | "place_id">;
      user_business_notes: Table<UserBusinessNoteRow, "user_id" | "place_id" | "body">;
      user_business_contacts: Table<UserBusinessContactRow, "user_id" | "place_id">;
      agent_tasks: Table<AgentTaskRow, "user_id" | "agent" | "kind" | "status", "id" | "created_at">;
      agent_events: Table<AgentEventRow, "user_id" | "agent" | "level" | "message", "id">;
      api_usage: Table<ApiUsageRow, "sku", "id">;
      application_settings: Table<ApplicationSettingRow, "key" | "value">;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
