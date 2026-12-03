-- ============================================================
-- SOLVE ONE · Migration 0017 — Global Problem Discovery
-- ============================================================
-- 原则：
-- - 仅增量变更；不删除已有列或历史数据
-- - 新增 4 张表：discovery_sources / discovery_imports /
--   discovery_ingestion / discovery_solutions
-- - problems / solutions 各加若干来源标记增量字段
-- - 所有约束以 SQLite CHECK/UNIQUE 落到数据库层
-- - 外部来源内容与社区原创内容物理隔离但逻辑同池
-- ============================================================

PRAGMA foreign_keys = ON;

-- ------------------------------------------------------------
-- 1. 来源平台配置
-- ------------------------------------------------------------
CREATE TABLE discovery_sources (
  id                  TEXT PRIMARY KEY,
  source_name         TEXT NOT NULL,
  source_type         TEXT NOT NULL
                      CHECK (source_type IN ('stack_exchange','zhihu','github_issues','reddit','other')),
  website_url         TEXT NOT NULL,
  api_endpoint        TEXT,
  permission_status   TEXT NOT NULL DEFAULT 'prohibited'
                      CHECK (permission_status IN ('allowed','restricted','prohibited')),
  commercial_use_allowed INTEGER NOT NULL DEFAULT 0,
  api_terms_url       TEXT,
  content_license_policy TEXT,
  enabled             INTEGER NOT NULL DEFAULT 0,
  config              TEXT NOT NULL DEFAULT '{}',
  last_checked_at     TEXT,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_discovery_sources_type
  ON discovery_sources (source_type);
CREATE INDEX idx_discovery_sources_enabled
  ON discovery_sources (enabled);

-- ------------------------------------------------------------
-- 2. 导入记录（含许可快照、审核状态、去重键）
-- ------------------------------------------------------------
CREATE TABLE discovery_imports (
  id                  TEXT PRIMARY KEY,
  source_id           TEXT NOT NULL REFERENCES discovery_sources(id) ON DELETE CASCADE,
  source_post_id      TEXT NOT NULL,
  source_url          TEXT NOT NULL,
  source_author       TEXT,
  source_author_url   TEXT,
  source_title        TEXT,
  source_body         TEXT,
  original_created_at TEXT,
  source_score        INTEGER,
  source_answer_count INTEGER,
  source_view_count   INTEGER,
  source_score_updated_at TEXT,
  collected_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  permission_status   TEXT NOT NULL DEFAULT 'pending_review'
                      CHECK (permission_status IN ('approved_open_license','explicit_permission','link_only','pending_review','prohibited')),
  content_license     TEXT,
  license_version     TEXT,
  license_url         TEXT,
  attribution_text    TEXT,
  commercial_use_allowed INTEGER NOT NULL DEFAULT 0,
  import_mode         TEXT NOT NULL DEFAULT 'link_only'
                      CHECK (import_mode IN ('link_only','full','translated')),
  review_status       TEXT NOT NULL DEFAULT 'pending'
                      CHECK (review_status IN ('pending','approved','rejected','dismissed')),
  reviewed_by         TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at         TEXT,
  dismissal_reason    TEXT,
  dismissed_at        TEXT,
  duplicate_of        TEXT REFERENCES discovery_imports(id),
  problem_id          TEXT REFERENCES problems(id) ON DELETE SET NULL,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (source_id, source_post_id)
);

CREATE INDEX idx_discovery_imports_source
  ON discovery_imports (source_id);
CREATE INDEX idx_discovery_imports_review
  ON discovery_imports (review_status, collected_at DESC);
CREATE INDEX idx_discovery_imports_problem
  ON discovery_imports (problem_id);
CREATE INDEX idx_discovery_imports_url
  ON discovery_imports (source_url);

-- ------------------------------------------------------------
-- 3. 采集历史（每次 API 触发的完整日志）
-- ------------------------------------------------------------
CREATE TABLE discovery_ingestion (
  id                  TEXT PRIMARY KEY,
  source_id           TEXT NOT NULL REFERENCES discovery_sources(id) ON DELETE CASCADE,
  triggered_by        TEXT REFERENCES users(id) ON DELETE SET NULL,
  triggered_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  params_json         TEXT NOT NULL DEFAULT '{}',
  api_endpoint        TEXT,
  api_version         TEXT,
  items_total         INTEGER,
  items_collected     INTEGER,
  items_rejected      INTEGER,
  duration_ms         INTEGER,
  status              TEXT NOT NULL DEFAULT 'completed'
                      CHECK (status IN ('completed','partial','failed')),
  error_message       TEXT,
  cursor_position     TEXT,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_discovery_ingestion_source
  ON discovery_ingestion (source_id, triggered_at DESC);
CREATE INDEX idx_discovery_ingestion_status
  ON discovery_ingestion (status);

-- ------------------------------------------------------------
-- 4. 外部方案（回答）记录
-- ------------------------------------------------------------
CREATE TABLE discovery_solutions (
  id                  TEXT PRIMARY KEY,
  import_id           TEXT NOT NULL REFERENCES discovery_imports(id) ON DELETE CASCADE,
  source_answer_id    TEXT NOT NULL,
  source_author       TEXT,
  source_author_url   TEXT,
  source_body         TEXT NOT NULL,
  source_score        INTEGER,
  original_created_at TEXT,
  accepted            INTEGER NOT NULL DEFAULT 0,
  solution_id         TEXT REFERENCES solutions(id) ON DELETE SET NULL,
  import_mode         TEXT NOT NULL DEFAULT 'link_only'
                      CHECK (import_mode IN ('link_only','full')),
  permission_status   TEXT NOT NULL DEFAULT 'pending_review',
  review_status       TEXT NOT NULL DEFAULT 'pending',
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (import_id, source_answer_id)
);

CREATE INDEX idx_discovery_solutions_import
  ON discovery_solutions (import_id);
CREATE INDEX idx_discovery_solutions_solution
  ON discovery_solutions (solution_id);

-- ------------------------------------------------------------
-- 5. problems 表增量：来源标记（共 12 列）
-- ------------------------------------------------------------
ALTER TABLE problems ADD COLUMN source_id TEXT;
ALTER TABLE problems ADD COLUMN import_id TEXT;
ALTER TABLE problems ADD COLUMN source_post_id TEXT;
ALTER TABLE problems ADD COLUMN original_url TEXT;
ALTER TABLE problems ADD COLUMN original_author TEXT;
ALTER TABLE problems ADD COLUMN original_created_at TEXT;
ALTER TABLE problems ADD COLUMN source_permission TEXT DEFAULT 'link_only';
ALTER TABLE problems ADD COLUMN source_score INTEGER;
ALTER TABLE problems ADD COLUMN source_score_updated_at TEXT;
ALTER TABLE problems ADD COLUMN source_license TEXT;
ALTER TABLE problems ADD COLUMN source_attribution TEXT;
ALTER TABLE problems ADD COLUMN is_imported INTEGER NOT NULL DEFAULT 0;
ALTER TABLE problems ADD COLUMN noindex INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_problems_imported
  ON problems (is_imported, created_at DESC);

-- ------------------------------------------------------------
-- 6. solutions 表增量：来源标记（共 7 列）
-- ------------------------------------------------------------
ALTER TABLE solutions ADD COLUMN source_answer_id TEXT;
ALTER TABLE solutions ADD COLUMN discovery_import_id TEXT;
ALTER TABLE solutions ADD COLUMN is_imported INTEGER NOT NULL DEFAULT 0;
ALTER TABLE solutions ADD COLUMN source_score INTEGER;
ALTER TABLE solutions ADD COLUMN source_score_updated_at TEXT;
ALTER TABLE solutions ADD COLUMN source_license TEXT;
ALTER TABLE solutions ADD COLUMN source_attribution TEXT;

CREATE INDEX IF NOT EXISTS idx_solutions_imported
  ON solutions (is_imported);
