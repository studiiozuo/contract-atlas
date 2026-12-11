// Table registry — mirrors supabase/migrations/0001_schema.sql exactly (tests/db verifies it
// against information_schema). The Postgres driver only ever interpolates identifiers from here.

export interface TableDef {
  columns: readonly string[];
  json: readonly string[];
  /** append-only financial / audit history: no update, no delete */
  immutable?: boolean;
  /** table has no org_id column */
  global?: boolean;
  /** table has an updated_at column */
  updatedAt?: boolean;
}

const base = ["id", "org_id", "created_at"] as const;
const mut = [...base, "updated_at"] as const;

export const TABLES = {
  organizations: { columns: ["id", "name", "slug", "is_demo", "settings", "created_at", "updated_at"], json: ["settings"], global: true, updatedAt: true },
  users: { columns: ["id", "email", "display_name", "password_hash", "auth_provider", "created_at", "updated_at"], json: [], global: true, updatedAt: true },
  organization_members: { columns: [...mut, "user_id", "role"], json: [], updatedAt: true },
  agents: {
    columns: [...mut, "agent_key", "name", "role", "avatar", "system_prompt_ref", "permitted_tools", "requires_approval_for", "status", "paused", "current_task_id", "xp", "level", "tasks_completed", "tasks_failed", "api_tokens", "api_cost_usd", "operating_cost_usd", "metrics", "last_active_at"],
    json: ["permitted_tools", "requires_approval_for", "metrics"], updatedAt: true,
  },
  agent_memories: { columns: [...mut, "agent_id", "kind", "content", "metadata", "importance"], json: ["metadata"], updatedAt: true },
  agent_permissions: { columns: [...mut, "agent_id", "tool", "allowed", "requires_approval"], json: [], updatedAt: true },
  campaigns: {
    columns: [...mut, "name", "official_url", "advertiser", "category", "platforms", "rate_per_1k_usd", "total_budget_usd", "remaining_budget_usd", "min_payout_usd", "max_reward_per_submission_usd", "eligibility_restrictions", "content_requirements", "required_hashtags", "required_disclosure", "required_branding", "allows_ai_generated", "source_permission", "source_permission_evidence", "submission_instructions", "expires_at", "status", "import_method", "terms_text", "last_verified_at", "qualification", "compliance", "created_by"],
    json: ["platforms", "required_hashtags", "qualification", "compliance"], updatedAt: true,
  },
  campaign_rules: { columns: [...mut, "campaign_id", "rule_type", "value", "evidence"], json: [], updatedAt: true },
  campaign_sources: { columns: [...mut, "campaign_id", "title", "source_url", "rights_basis", "authorization_evidence", "attested_by", "attested_at", "status"], json: [], updatedAt: true },
  source_assets: {
    columns: [...mut, "campaign_id", "campaign_source_id", "storage_key", "original_filename", "mime_type", "size_bytes", "sha256", "duration_s", "width", "height", "fps", "has_audio", "probe", "analysis", "status", "error"],
    json: ["probe", "analysis"], updatedAt: true,
  },
  transcriptions: { columns: [...mut, "source_asset_id", "engine", "model", "language", "status", "full_text", "word_count", "duration_s", "cost_usd"], json: [], updatedAt: true },
  transcript_segments: { columns: [...mut, "transcription_id", "idx", "start_s", "end_s", "text", "speaker", "words", "topic"], json: ["words"], updatedAt: true },
  clip_candidates: {
    columns: [...mut, "campaign_id", "source_asset_id", "start_s", "end_s", "transcript_excerpt", "score", "score_breakdown", "suggested_title", "suggested_caption", "suggested_hashtags", "editing_notes", "analyzer", "status"],
    json: ["score_breakdown", "suggested_hashtags"], updatedAt: true,
  },
  clip_projects: {
    columns: [...mut, "campaign_id", "source_asset_id", "candidate_id", "title", "start_s", "end_s", "captions", "caption_style", "crop", "hook_text", "cta_text", "export_settings", "stage", "experiment_tag", "variant", "viral_score", "quality_score", "production_cost_usd", "assigned_agent_key", "current_render_id", "revision_notes", "publish_caption"],
    json: ["captions", "caption_style", "crop", "export_settings"], updatedAt: true,
  },
  render_jobs: { columns: [...mut, "clip_project_id", "task_id", "status", "params", "error", "started_at", "finished_at", "ffmpeg_seconds", "cost_usd"], json: ["params"], updatedAt: true },
  rendered_clips: { columns: [...mut, "clip_project_id", "render_job_id", "storage_key", "thumbnail_key", "duration_s", "width", "height", "size_bytes", "sha256", "average_hash"], json: [], updatedAt: true },
  quality_reviews: { columns: [...mut, "clip_project_id", "rendered_clip_id", "score", "passed", "checks", "issues", "reviewer"], json: ["checks", "issues"], updatedAt: true },
  approval_requests: {
    columns: [...mut, "kind", "subject_table", "subject_id", "title", "summary", "payload", "payload_hash", "status", "requested_by_agent", "decided_by", "decided_at", "decision_note", "signature"],
    json: ["payload"], updatedAt: true,
  },
  social_accounts: { columns: [...mut, "platform", "handle", "display_name", "connection", "status", "daily_post_limit"], json: [], updatedAt: true },
  publishing_jobs: {
    columns: [...mut, "clip_project_id", "rendered_clip_id", "approval_request_id", "social_account_id", "platform", "mode", "status", "caption", "hashtags", "instructions"],
    json: ["hashtags"], updatedAt: true,
  },
  published_posts: { columns: [...mut, "publishing_job_id", "clip_project_id", "campaign_id", "social_account_id", "platform", "url", "external_id", "published_at"], json: [], updatedAt: true },
  campaign_submissions: {
    columns: [...mut, "campaign_id", "published_post_id", "clip_project_id", "platform", "url", "submitted_at", "status", "external_reference", "rejection_reason", "total_views", "eligible_views", "estimated_reward_usd", "approved_reward_usd"],
    json: [], updatedAt: true,
  },
  view_metrics: {
    columns: [...base, "published_post_id", "campaign_submission_id", "captured_at", "views", "eligible_views", "avg_watch_seconds", "completion_rate", "likes", "comments", "shares", "source"],
    json: [], immutable: true,
  },
  reward_transactions: { columns: [...base, "campaign_id", "campaign_submission_id", "kind", "amount_usd", "note", "recorded_by", "occurred_at"], json: [], immutable: true },
  payouts: {
    columns: [...base, "campaign_id", "campaign_submission_id", "kind", "amount_usd", "currency", "payer", "payout_reference", "received_at", "reconciled_at", "note", "recorded_by"],
    json: [], immutable: true,
  },
  expenses: { columns: [...base, "category", "vendor", "amount_usd", "agent_id", "task_id", "campaign_id", "description", "is_estimate", "incurred_at"], json: [], immutable: true },
  budget_limits: {
    columns: [...mut, "daily_spend_limit_usd", "paid_services_authorized", "daily_render_limit", "concurrent_jobs", "max_source_seconds", "max_daily_tokens", "max_campaign_exposure_usd", "max_storage_bytes"],
    json: [], updatedAt: true,
  },
  agent_achievements: { columns: [...base, "agent_id", "achievement_key", "title", "description", "metadata", "unlocked_at"], json: ["metadata"] },
  office_upgrades: { columns: [...base, "level", "name", "threshold_usd", "lifetime_received_usd", "unlocked_at"], json: [] },
  agent_tasks: {
    columns: [...mut, "campaign_id", "agent_id", "agent_key", "task_type", "parent_task_id", "depends_on", "priority", "status", "input_payload", "output_schema", "output_payload", "error", "retry_count", "max_retries", "run_after", "deadline", "cost_ceiling_usd", "cost_usd", "requires_approval", "approval_request_id", "idempotency_key", "lease_expires_at", "started_at", "finished_at"],
    json: ["depends_on", "input_payload", "output_payload"], updatedAt: true,
  },
  agent_events: { columns: [...base, "agent_key", "task_id", "campaign_id", "event_type", "level", "message", "data"], json: ["data"], immutable: true },
  integration_connections: {
    columns: [...mut, "provider", "status", "encrypted_credentials", "scopes", "last_success_at", "last_tested_at", "last_error", "usage_count", "metadata"],
    json: ["scopes", "metadata"], updatedAt: true,
  },
  audit_logs: { columns: [...base, "actor_type", "actor_id", "action", "subject_table", "subject_id", "details"], json: ["details"], immutable: true },
  notifications: { columns: [...mut, "user_id", "kind", "title", "body", "link", "read_at"], json: [], updatedAt: true },
} as const satisfies Record<string, TableDef>;

export type TableName = keyof typeof TABLES;
export const TABLE_NAMES = Object.keys(TABLES) as TableName[];
export function tableDef(t: TableName): TableDef {
  return TABLES[t] as TableDef;
}
