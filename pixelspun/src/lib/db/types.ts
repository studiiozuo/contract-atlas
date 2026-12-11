// Row types (snake_case = column names). Timestamps are ISO strings, numerics are numbers.

export type ISO = string;
export type Json = Record<string, unknown>;

export const AGENT_STATUSES = ["IDLE", "RESEARCHING", "ANALYZING", "PROCESSING", "RENDERING", "REVIEWING", "WAITING_FOR_APPROVAL", "PUBLISHING", "RECONCILING", "BLOCKED", "FAILED", "COMPLETED"] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export const TASK_STATUSES = ["queued", "waiting_dependencies", "running", "waiting_approval", "blocked", "succeeded", "failed", "cancelled", "dead_letter"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const CAMPAIGN_STATUSES = ["DISCOVERED", "UNDER_REVIEW", "APPROVED", "ACTIVE", "PAUSED", "BUDGET_EXHAUSTED", "EXPIRED", "REJECTED"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const CATEGORIES = ["music", "podcast", "gaming", "entertainment", "finance", "business", "sports", "lifestyle", "education", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export const PLATFORMS = ["tiktok", "instagram", "youtube", "other"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const CLIP_STAGES = ["source_imported", "transcribing", "candidates", "editing", "rendering", "quality_review", "awaiting_approval", "ready_to_publish", "published", "submitted", "approved", "paid", "rejected"] as const;
export type ClipStage = (typeof CLIP_STAGES)[number];

export type MemberRole = "owner" | "admin" | "operator" | "viewer";
export type SourcePermission = "explicit" | "implicit" | "none" | "unknown";
export type RightsBasis = "campaign_provided" | "own_content" | "licensed" | "public_domain";
export type ApprovalStatus = "pending" | "approved" | "rejected" | "revision_requested" | "expired";
export type ApprovalKind = "clip_publication" | "compliance_review" | "budget_authorization" | "campaign_activation" | "paid_service";
export type SubmissionStatus = "draft" | "submitted" | "approved" | "rejected" | "paid";
export type RewardKind = "estimated" | "submitted" | "approved" | "rejected" | "adjustment";
export type ExpenseCategory = "api" | "rendering" | "storage" | "transcription" | "generation" | "subscription" | "other";
export type IntegrationStatus = "CONNECTED" | "NOT_CONNECTED" | "ACTION_REQUIRED" | "UNSUPPORTED" | "ERROR";
export type AutonomyMode = "manual" | "semi_autonomous" | "autopilot";

interface Base { id: string; org_id: string; created_at: ISO }
interface Mut extends Base { updated_at: ISO }

export interface OrgSettings {
  autonomy_mode: AutonomyMode;
  workforce_state: "running" | "paused";
  emergency_stop: boolean;
  quality_min_score: number;
  viral_auto_render_min: number;
  report_hour_utc: number;
  report_enabled: boolean;
  last_report_date?: string;
  income_target_usd: number;
  estimated_compute_cost_per_render_minute_usd: number;
}
export interface Organization { id: string; name: string; slug: string; is_demo: boolean; settings: Partial<OrgSettings>; created_at: ISO; updated_at: ISO }
export interface User { id: string; email: string; display_name: string; password_hash: string | null; auth_provider: "local" | "supabase"; created_at: ISO; updated_at: ISO }
export interface OrganizationMember extends Mut { user_id: string; role: MemberRole }

export interface Agent extends Mut {
  agent_key: string; name: string; role: string; avatar: string; system_prompt_ref: string;
  permitted_tools: string[]; requires_approval_for: string[]; status: AgentStatus; paused: boolean;
  current_task_id: string | null; xp: number; level: number; tasks_completed: number; tasks_failed: number;
  api_tokens: number; api_cost_usd: number; operating_cost_usd: number; metrics: Json; last_active_at: ISO | null;
}
export interface AgentMemory extends Mut { agent_id: string; kind: string; content: string; metadata: Json; importance: number }
export interface AgentPermission extends Mut { agent_id: string; tool: string; allowed: boolean; requires_approval: boolean }

export interface Campaign extends Mut {
  name: string; official_url: string | null; advertiser: string; category: Category; platforms: Platform[];
  rate_per_1k_usd: number; total_budget_usd: number | null; remaining_budget_usd: number | null;
  min_payout_usd: number | null; max_reward_per_submission_usd: number | null;
  eligibility_restrictions: string; content_requirements: string; required_hashtags: string[];
  required_disclosure: string; required_branding: string; allows_ai_generated: boolean | null;
  source_permission: SourcePermission; source_permission_evidence: string; submission_instructions: string;
  expires_at: ISO | null; status: CampaignStatus; import_method: string; terms_text: string;
  last_verified_at: ISO | null; qualification: Json | null; compliance: Json | null; created_by: string | null;
}
export interface CampaignRule extends Mut { campaign_id: string; rule_type: string; value: string; evidence: string }
export interface CampaignSource extends Mut {
  campaign_id: string; title: string; source_url: string | null; rights_basis: RightsBasis; authorization_evidence: string;
  attested_by: string | null; attested_at: ISO; status: "pending" | "authorized" | "rejected";
}
export interface SourceAsset extends Mut {
  campaign_id: string; campaign_source_id: string; storage_key: string; original_filename: string; mime_type: string;
  size_bytes: number; sha256: string; duration_s: number | null; width: number | null; height: number | null; fps: number | null;
  has_audio: boolean | null; probe: Json | null; analysis: Json | null; status: string; error: string | null;
}
export interface Transcription extends Mut {
  source_asset_id: string; engine: string; model: string | null; language: string | null; status: string;
  full_text: string; word_count: number; duration_s: number | null; cost_usd: number;
}
export interface Word { start: number; end: number; word: string; probability?: number }
export interface TranscriptSegment extends Mut {
  transcription_id: string; idx: number; start_s: number; end_s: number; text: string; speaker: string | null; words: Word[]; topic: string | null;
}
export interface ClipCandidate extends Mut {
  campaign_id: string; source_asset_id: string; start_s: number; end_s: number; transcript_excerpt: string; score: number;
  score_breakdown: Json; suggested_title: string; suggested_caption: string; suggested_hashtags: string[]; editing_notes: string;
  analyzer: string; status: "proposed" | "selected" | "dismissed";
}
export interface Caption { start: number; end: number; text: string; emphasis?: string[] }
export interface CaptionStyle { preset: "bold" | "karaoke" | "minimal" | "podcast" | "gaming"; font?: string; primary_color?: string; highlight_color?: string; font_size?: number; position?: "lower" | "middle" }
export interface Crop { mode: "blur" | "center" | "face" | "manual"; x_center?: number; zoom?: number }
export interface ClipProject extends Mut {
  campaign_id: string; source_asset_id: string; candidate_id: string | null; title: string; start_s: number; end_s: number;
  captions: Caption[]; caption_style: CaptionStyle; crop: Crop; hook_text: string; cta_text: string; export_settings: Json;
  stage: ClipStage; experiment_tag: string | null; variant: string | null; viral_score: number | null; quality_score: number | null;
  production_cost_usd: number; assigned_agent_key: string | null; current_render_id: string | null; revision_notes: string; publish_caption: string;
}
export interface RenderJob extends Mut {
  clip_project_id: string; task_id: string | null; status: "queued" | "rendering" | "succeeded" | "failed"; params: Json;
  error: string | null; started_at: ISO | null; finished_at: ISO | null; ffmpeg_seconds: number | null; cost_usd: number;
}
export interface RenderedClip extends Mut {
  clip_project_id: string; render_job_id: string; storage_key: string; thumbnail_key: string | null; duration_s: number;
  width: number; height: number; size_bytes: number; sha256: string; average_hash: string | null;
}
export interface QualityReview extends Mut {
  clip_project_id: string; rendered_clip_id: string; score: number; passed: boolean; checks: Json; issues: string[]; reviewer: string;
}
export interface ApprovalRequest extends Mut {
  kind: ApprovalKind; subject_table: string; subject_id: string; title: string; summary: string; payload: Json; payload_hash: string;
  status: ApprovalStatus; requested_by_agent: string | null; decided_by: string | null; decided_at: ISO | null;
  decision_note: string | null; signature: string | null;
}
export interface SocialAccount extends Mut { platform: Platform; handle: string; display_name: string; connection: "manual" | "oauth"; status: string; daily_post_limit: number }
export interface PublishingJob extends Mut {
  clip_project_id: string; rendered_clip_id: string; approval_request_id: string; social_account_id: string | null; platform: Platform;
  mode: "manual" | "api"; status: "prepared" | "published" | "failed" | "cancelled"; caption: string; hashtags: string[]; instructions: string;
}
export interface PublishedPost extends Mut {
  publishing_job_id: string | null; clip_project_id: string; campaign_id: string; social_account_id: string | null;
  platform: Platform; url: string; external_id: string | null; published_at: ISO;
}
export interface CampaignSubmission extends Mut {
  campaign_id: string; published_post_id: string; clip_project_id: string; platform: Platform; url: string; submitted_at: ISO | null;
  status: SubmissionStatus; external_reference: string | null; rejection_reason: string | null; total_views: number; eligible_views: number;
  estimated_reward_usd: number; approved_reward_usd: number | null;
}
export interface ViewMetric extends Base {
  published_post_id: string; campaign_submission_id: string | null; captured_at: ISO; views: number; eligible_views: number;
  avg_watch_seconds: number | null; completion_rate: number | null; likes: number; comments: number; shares: number; source: "manual" | "api";
}
export interface RewardTransaction extends Base {
  campaign_id: string; campaign_submission_id: string; kind: RewardKind; amount_usd: number; note: string; recorded_by: string | null; occurred_at: ISO;
}
export interface Payout extends Base {
  campaign_id: string | null; campaign_submission_id: string | null; kind: "payout" | "reversal"; amount_usd: number; currency: string;
  payer: string; payout_reference: string; received_at: ISO; reconciled_at: ISO; note: string; recorded_by: string | null;
}
export interface Expense extends Base {
  category: ExpenseCategory; vendor: string; amount_usd: number; agent_id: string | null; task_id: string | null; campaign_id: string | null;
  description: string; is_estimate: boolean; incurred_at: ISO;
}
export interface BudgetLimits extends Mut {
  daily_spend_limit_usd: number; paid_services_authorized: boolean; daily_render_limit: number; concurrent_jobs: number;
  max_source_seconds: number; max_daily_tokens: number; max_campaign_exposure_usd: number; max_storage_bytes: number;
}
export interface AgentAchievement extends Base { agent_id: string | null; achievement_key: string; title: string; description: string; metadata: Json; unlocked_at: ISO }
export interface OfficeUpgrade extends Base { level: number; name: string; threshold_usd: number; lifetime_received_usd: number; unlocked_at: ISO }
export interface AgentTask extends Mut {
  campaign_id: string | null; agent_id: string | null; agent_key: string; task_type: string; parent_task_id: string | null;
  depends_on: string[]; priority: number; status: TaskStatus; input_payload: Json; output_schema: string; output_payload: Json | null;
  error: string | null; retry_count: number; max_retries: number; run_after: ISO; deadline: ISO | null; cost_ceiling_usd: number;
  cost_usd: number; requires_approval: boolean; approval_request_id: string | null; idempotency_key: string;
  lease_expires_at: ISO | null; started_at: ISO | null; finished_at: ISO | null;
}
export interface AgentEvent extends Base {
  agent_key: string | null; task_id: string | null; campaign_id: string | null; event_type: string;
  level: "info" | "success" | "warn" | "error"; message: string; data: Json;
}
export interface IntegrationConnection extends Mut {
  provider: string; status: IntegrationStatus; encrypted_credentials: string | null; scopes: string[]; last_success_at: ISO | null;
  last_tested_at: ISO | null; last_error: string | null; usage_count: number; metadata: Json;
}
export interface AuditLog extends Base { actor_type: "user" | "agent" | "system"; actor_id: string; action: string; subject_table: string | null; subject_id: string | null; details: Json }
export interface Notification extends Mut { user_id: string | null; kind: string; title: string; body: string; link: string | null; read_at: ISO | null }

export interface RowMap {
  organizations: Organization; users: User; organization_members: OrganizationMember; agents: Agent; agent_memories: AgentMemory;
  agent_permissions: AgentPermission; campaigns: Campaign; campaign_rules: CampaignRule; campaign_sources: CampaignSource;
  source_assets: SourceAsset; transcriptions: Transcription; transcript_segments: TranscriptSegment; clip_candidates: ClipCandidate;
  clip_projects: ClipProject; render_jobs: RenderJob; rendered_clips: RenderedClip; quality_reviews: QualityReview;
  approval_requests: ApprovalRequest; social_accounts: SocialAccount; publishing_jobs: PublishingJob; published_posts: PublishedPost;
  campaign_submissions: CampaignSubmission; view_metrics: ViewMetric; reward_transactions: RewardTransaction; payouts: Payout;
  expenses: Expense; budget_limits: BudgetLimits; agent_achievements: AgentAchievement; office_upgrades: OfficeUpgrade;
  agent_tasks: AgentTask; agent_events: AgentEvent; integration_connections: IntegrationConnection; audit_logs: AuditLog; notifications: Notification;
}
