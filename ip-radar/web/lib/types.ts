export type Metric = { value: number | null; source: string; url?: string; retrieved_at?: string; note?: string };

export type Story = {
  id: number;
  title: string;
  author: string | null;
  author_birth: number | null;
  author_death: number | null;
  pub_year: number | null;
  pub_year_source: string | null;
  country_of_origin: string | null;
  language: string | null;
  categories: string[];
  synopsis: string | null;
  synopsis_source: string | null;
  cover_url: string | null;
  cover_note: string | null;
  audiences: string[];
  metrics: Record<string, Metric>;
  copyright_status: string;
  copyright_confidence: string | null;
  copyright_expires_note: string | null;
  overall_score: number | null;
  score_provisional: boolean;
  franchise_potential: number | null;
  merch_potential: number | null;
  est_production_cost: number | null;
  saturation: string | null;
  pipeline_stage: string;
  approval_state: string;
  watchlist: boolean;
  is_demo: boolean;
  discovered_via: string | null;
  discovered_at: string | null;
  source_links: { source: string; url: string; title: string }[];
  subjects: string[];
  editions?: {
    id: number; source: string; source_id: string; title: string; pub_year: number | null; translators: string[];
    illustrators: string[]; identifiers: Record<string, unknown>; url: string; flags: Record<string, unknown>; fetched_at: string;
  }[];
  word_count_est?: number | null;
};

export type Dimension = {
  key: string; label: string; fraction: number; points: number; weight: number; rationale: string; basis: "measured" | "derived" | "assessed";
  confidence: string; evidence: { claim?: string; source?: string; url?: string; value?: unknown }[] | string[]; missing: string[]; risks: string[];
};

export type Task = {
  id: number; agent: string; type: string; target_type: string | null; target_id: number | null; status: string; error: string | null;
  attempts: number; tokens_in: number; tokens_out: number; cost_usd: number; requested_by: string; result: unknown;
  created_at: string | null; started_at: string | null; finished_at: string | null;
};

export type Agent = {
  code: string; name: string; role: string; tasks: string[]; status: string; current: Task | null; queued: number; completed: number;
  failures: number; tokens_in: number; tokens_out: number; cost_usd: number; last: Task | null;
};

export type Asset = {
  id: number; kind: string; platform: string | null; prompt: string | null; url: string | null; status: string; version: number;
  notes: string | null; episode_id: number | null; character_id: number | null; franchise_id: number; created_at: string;
};

export type EpisodeBrief = {
  id: number; number: number; title: string; logline: string; status: string; duration_sec: number; generated_by: string;
  has_script: boolean; platforms: string[];
};

export type Character = {
  id: number; name: string; role: string; source_basis: string; original_elements: string; design_brief: string;
  reference_prompt: string; consistency: Record<string, unknown> | string | null; approval_status: string;
};

export type FranchiseDetail = {
  id: number; name: string; concept: string; target_audience: string; bible: Record<string, unknown>; world: unknown; strategy: unknown;
  distribution: Record<string, unknown> | null; merchandise: Record<string, unknown>[] | null; generated_by: string; story: Story;
  characters: Character[];
  seasons: { id: number; number: number; title: string; synopsis: string; status: string; aspect: string; episodes: EpisodeBrief[] }[];
  assets: Asset[];
  projections: { id: number; name: string; results: Record<string, unknown>; created_at: string }[];
};

export type FranchiseBrief = {
  id: number; name: string; status: string; generated_by: string; is_demo: boolean; characters: number; story_id: number; story_title: string;
  target_audience: string; concept: string; episodes_total: number; episodes_scripted: number; merch: number;
  visual_identity: Record<string, unknown> | null;
  seasons: { id: number; number: number; title: string; episodes: number; status: string }[];
};
