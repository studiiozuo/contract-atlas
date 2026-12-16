-- PixelSpun Music Video Command Center — initial schema
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS artists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  identity_json TEXT NOT NULL DEFAULT '{}',   -- reusable artist identity (look, wardrobe, palette)
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS albums (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artist_id INTEGER REFERENCES artists(id),
  title TEXT NOT NULL,
  aesthetic TEXT,
  identity_json TEXT NOT NULL DEFAULT '{}',   -- unified album visual identity
  release_date TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS songs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artist_id INTEGER REFERENCES artists(id),
  album_id INTEGER REFERENCES albums(id),
  track_no INTEGER,
  title TEXT NOT NULL,
  source TEXT NOT NULL,                 -- upload | url
  source_url TEXT,
  file_path TEXT NOT NULL,
  sha256 TEXT NOT NULL UNIQUE,          -- duplicate detection
  format TEXT,
  duration REAL,
  cover_path TEXT,
  lyrics_manual TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  commercial_use TEXT NOT NULL DEFAULT 'unknown', -- declared: commercial | non_commercial | unknown
  analysis_path TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS video_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  song_id INTEGER REFERENCES songs(id),
  album_id INTEGER REFERENCES albums(id),
  title TEXT NOT NULL,
  aesthetic TEXT NOT NULL,
  creative_brief TEXT,
  aspect TEXT NOT NULL DEFAULT '16:9',
  resolution TEXT NOT NULL DEFAULT '1080p',
  lip_sync INTEGER NOT NULL DEFAULT 0,
  captions INTEGER NOT NULL DEFAULT 1,
  max_spend_usd REAL NOT NULL DEFAULT 0,
  spent_usd REAL NOT NULL DEFAULT 0,
  stage TEXT NOT NULL DEFAULT 'IMPORTED',
  status TEXT NOT NULL DEFAULT 'idle',   -- idle | running | paused | waiting_compute | failed | awaiting_audio | done
  status_message TEXT,
  concept TEXT,
  treatment_json TEXT,
  approved_at TEXT,
  quality_score REAL,
  edit_progress REAL NOT NULL DEFAULT 0,
  lip_sync_status TEXT,
  master_path TEXT,
  outputs_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS characters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artist_id INTEGER REFERENCES artists(id),
  album_id INTEGER REFERENCES albums(id),
  name TEXT NOT NULL,
  role TEXT,
  description TEXT NOT NULL,
  wardrobe TEXT,
  seed INTEGER NOT NULL,
  reference_asset_id INTEGER,
  user_reference_path TEXT,
  photo_authorized INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS visual_assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES video_projects(id),
  kind TEXT NOT NULL,                   -- character_sheet | scene_image | user_upload | thumbnail
  path TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT,
  native_ai INTEGER NOT NULL DEFAULT 0, -- 1 = produced by an AI model, 0 = procedural/motion graphics/user
  prompt TEXT,
  seed INTEGER,
  cache_key TEXT,
  width INTEGER, height INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_assets_cache ON visual_assets(cache_key);

CREATE TABLE IF NOT EXISTS scenes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES video_projects(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  start REAL NOT NULL,
  end REAL NOT NULL,
  section TEXT,
  act TEXT,
  lyrics TEXT,
  character TEXT,
  location TEXT,
  camera_move TEXT,
  character_move TEXT,
  image_prompt TEXT,
  video_prompt TEXT,
  negative_prompt TEXT,
  transition TEXT,
  provider TEXT,
  reference_assets TEXT,
  seed INTEGER,
  energy REAL,
  bass_hits TEXT NOT NULL DEFAULT '[]',
  asset_id INTEGER REFERENCES visual_assets(id),
  status TEXT NOT NULL DEFAULT 'pending', -- pending | generating | done | failed | fallback
  error TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_scenes_project ON scenes(project_id, idx);

CREATE TABLE IF NOT EXISTS agent_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES video_projects(id) ON DELETE CASCADE,
  agent TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'idle',  -- idle | working | completed | waiting_compute | failed | requires_approval
  message TEXT,
  started_at TEXT, finished_at TEXT,
  UNIQUE(project_id, agent)
);

CREATE TABLE IF NOT EXISTS generation_providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,                   -- image | video | procedural
  enabled INTEGER NOT NULL DEFAULT 1,
  priority INTEGER NOT NULL DEFAULT 50,
  status TEXT NOT NULL DEFAULT 'unknown',
  status_detail TEXT,
  checked_at TEXT,
  models TEXT,
  cost_per_request_usd REAL NOT NULL DEFAULT 0,
  daily_limit INTEGER,
  license TEXT,
  hardware TEXT,
  callable_from_worker INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS generation_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES video_projects(id),
  scene_id INTEGER,
  provider_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  prompt TEXT,
  status TEXT NOT NULL,                 -- refused | running | done | failed
  cost_usd REAL NOT NULL DEFAULT 0,
  gate_report TEXT,                     -- zero-cost validation report (JSON)
  error TEXT,
  duration_s REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS render_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES video_projects(id),
  output TEXT NOT NULL,
  path TEXT,
  status TEXT NOT NULL,
  detail TEXT,
  duration_s REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quality_assessments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES video_projects(id),
  score REAL NOT NULL,
  report_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS connected_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform TEXT NOT NULL,
  account_name TEXT,
  status TEXT NOT NULL DEFAULT 'not_connected', -- not_connected | pending_oauth | connected | manual_only | error
  permissions TEXT,
  credentials_enc TEXT,                 -- Fernet-encrypted JSON (tokens / client secrets)
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(platform)
);

CREATE TABLE IF NOT EXISTS publishing_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES video_projects(id),
  platform TEXT NOT NULL,
  output TEXT NOT NULL,
  title TEXT, caption TEXT, hashtags TEXT, description TEXT,
  status TEXT NOT NULL DEFAULT 'draft', -- draft | queued | uploading | published | failed | manual_package
  progress REAL NOT NULL DEFAULT 0,
  content_sha256 TEXT,
  published_url TEXT,
  error TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(project_id, platform)
);

CREATE TABLE IF NOT EXISTS error_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER,
  source TEXT NOT NULL,
  message TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Persistent task queue
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued', -- queued | running | done | failed | cancelled
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  run_after TEXT NOT NULL DEFAULT (datetime('now')),
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tasks_claim ON tasks(status, run_after);

-- Event log that drives the live dashboard (SSE)
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER,
  type TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
