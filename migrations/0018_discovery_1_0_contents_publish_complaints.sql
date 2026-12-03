-- ============================================================
-- SOLVE ONE · Migration 0018 — Discovery 1.0 完整产品
-- ============================================================
-- 基线：0017_discovery_sources_imports_ingestion.sql（已执行）
-- 新增 9 张表：
--   1. discovery_contents       内容主表（四类内容）
--   2. discovery_licenses       授权证明
--   3. discovery_translations   翻译历史
--   4. discovery_versions       编辑版本
--   5. discovery_reviews        审核记录（许可 + 质量）
--   6. discovery_publish_logs   发布日志
--   7. discovery_complaints     版权/内容投诉
--   8. discovery_service_requests 专业服务请求
--   9. discovery_status_logs    统一状态变更审计
-- 约束：不修改 0017 已创建的表
-- ============================================================

PRAGMA foreign_keys = ON;

-- ------------------------------------------------------------
-- 1. discovery_contents — 内容主表
-- ------------------------------------------------------------
CREATE TABLE discovery_contents (
  id                  TEXT PRIMARY KEY,
  content_type        TEXT NOT NULL
                      CHECK (content_type IN ('raw_external','imported_external','solvedited','solveoriginal')),
  discovery_source_id TEXT REFERENCES discovery_sources(id) ON DELETE SET NULL,
  source_import_id    TEXT REFERENCES discovery_imports(id) ON DELETE SET NULL,
  problem_id          TEXT REFERENCES problems(id) ON DELETE SET NULL,

  -- 外部来源元数据
  source_post_id      TEXT,
  source_url          TEXT,
  source_author       TEXT,
  source_author_url   TEXT,

  -- 正文（分类型）
  title               TEXT NOT NULL,
  body                TEXT,                      -- raw_external / imported_external
  edited_body         TEXT,                      -- solvedited
  original_body       TEXT,                      -- solveoriginal

  -- 语言 + 翻译
  language            TEXT NOT NULL DEFAULT 'en',
  translated_title    TEXT,
  translated_body     TEXT,
  translation_ai      INTEGER NOT NULL DEFAULT 0,

  -- 许可
  permission_status   TEXT NOT NULL DEFAULT 'pending_review'
                      CHECK (permission_status IN ('approved_open_license','explicit_permission','link_only','pending_review','prohibited')),
  content_license     TEXT,
  license_version     TEXT,
  license_url         TEXT,
  attribution_text    TEXT,
  commercial_use_allowed INTEGER NOT NULL DEFAULT 0,
  import_allowed      INTEGER NOT NULL DEFAULT 0,
  translate_allowed   INTEGER NOT NULL DEFAULT 0,
  adapt_allowed       INTEGER NOT NULL DEFAULT 0,

  -- 生命周期状态（统一状态机）
  content_status      TEXT NOT NULL DEFAULT 'discovered'
                      CHECK (content_status IN (
                        'discovered','classified','deduplicated',
                        'permission_pending','approved','link_only','rejected',
                        'edited','reviewed','published','updated','hidden','takedown')),
  published_at        TEXT,
  hidden_at           TEXT,
  taken_down_at       TEXT,
  takedown_reason     TEXT,

  -- 热度快照
  source_score        INTEGER,
  source_answer_count INTEGER,
  source_view_count   INTEGER,
  source_score_updated_at TEXT,

  -- 分类/标签/精选
  category_slug       TEXT,
  tags                TEXT NOT NULL DEFAULT '[]',
  is_featured         INTEGER NOT NULL DEFAULT 0,

  -- SEO
  slug                TEXT NOT NULL UNIQUE,
  meta_description    TEXT,
  noindex             INTEGER NOT NULL DEFAULT 0,

  -- 统计
  view_count          INTEGER NOT NULL DEFAULT 0,
  bookmark_count      INTEGER NOT NULL DEFAULT 0,
  service_request_count INTEGER NOT NULL DEFAULT 0,

  -- 时间戳
  collected_at        TEXT NOT NULL,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at          TEXT
);

CREATE INDEX idx_discovery_contents_status
  ON discovery_contents (content_status, updated_at DESC);
CREATE INDEX idx_discovery_contents_permission
  ON discovery_contents (permission_status);
CREATE INDEX idx_discovery_contents_source
  ON discovery_contents (discovery_source_id);
CREATE INDEX idx_discovery_contents_category
  ON discovery_contents (category_slug);
CREATE INDEX idx_discovery_contents_type
  ON discovery_contents (content_type);
CREATE INDEX idx_discovery_contents_import
  ON discovery_contents (source_import_id);
CREATE INDEX idx_discovery_contents_slug
  ON discovery_contents (slug);

-- ------------------------------------------------------------
-- 2. discovery_licenses — 授权证明
-- ------------------------------------------------------------
CREATE TABLE discovery_licenses (
  id                  TEXT PRIMARY KEY,
  content_id          TEXT NOT NULL REFERENCES discovery_contents(id) ON DELETE CASCADE,
  proof_type          TEXT NOT NULL
                      CHECK (proof_type IN ('api_return','url_screenshot','email_confirmation','contract_attachment','manual_declaration','other')),
  proof_url           TEXT,
  proof_text          TEXT,
  verified_by         TEXT REFERENCES users(id) ON DELETE SET NULL,
  verified_at         TEXT,
  expires_at          TEXT,
  notes               TEXT,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_discovery_licenses_content
  ON discovery_licenses (content_id);

-- ------------------------------------------------------------
-- 3. discovery_translations — 翻译历史
-- ------------------------------------------------------------
CREATE TABLE discovery_translations (
  id                  TEXT PRIMARY KEY,
  content_id          TEXT NOT NULL REFERENCES discovery_contents(id) ON DELETE CASCADE,
  language_code       TEXT NOT NULL,
  title               TEXT,
  body                TEXT,
  is_ai               INTEGER NOT NULL DEFAULT 0,
  created_by          TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(content_id, language_code)
);

CREATE INDEX idx_discovery_translations_content
  ON discovery_translations (content_id, language_code);

-- ------------------------------------------------------------
-- 4. discovery_versions — 编辑版本（每次编辑记录 diff）
-- ------------------------------------------------------------
CREATE TABLE discovery_versions (
  id                  TEXT PRIMARY KEY,
  content_id          TEXT NOT NULL REFERENCES discovery_contents(id) ON DELETE CASCADE,
  version_no          INTEGER NOT NULL,
  edited_body         TEXT,
  edited_title        TEXT,
  diff_summary        TEXT,
  change_type         TEXT NOT NULL DEFAULT 'edit'
                      CHECK (change_type IN ('edit','publish','hide','takedown','restore')),
  edited_by           TEXT REFERENCES users(id) ON DELETE SET NULL,
  edited_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(content_id, version_no)
);

CREATE INDEX idx_discovery_versions_content
  ON discovery_versions (content_id, version_no DESC);

-- ------------------------------------------------------------
-- 5. discovery_reviews — 审核记录
-- ------------------------------------------------------------
CREATE TABLE discovery_reviews (
  id                  TEXT PRIMARY KEY,
  content_id          TEXT NOT NULL REFERENCES discovery_contents(id) ON DELETE CASCADE,
  review_type         TEXT NOT NULL
                      CHECK (review_type IN ('permission','content_quality','final')),
  decision            TEXT NOT NULL
                      CHECK (decision IN ('approve','reject','needs_revision','link_only')),
  reviewer_id         TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reviewed_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  comment             TEXT,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_discovery_reviews_content
  ON discovery_reviews (content_id, reviewed_at DESC);

-- ------------------------------------------------------------
-- 6. discovery_publish_logs — 发布动作日志
-- ------------------------------------------------------------
CREATE TABLE discovery_publish_logs (
  id                  TEXT PRIMARY KEY,
  content_id          TEXT NOT NULL REFERENCES discovery_contents(id) ON DELETE CASCADE,
  action              TEXT NOT NULL
                      CHECK (action IN ('publish','hide','takedown','restore','update')),
  actor_id            TEXT REFERENCES users(id) ON DELETE SET NULL,
  note                TEXT,
  acted_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_discovery_publish_logs_content
  ON discovery_publish_logs (content_id, acted_at DESC);

-- ------------------------------------------------------------
-- 7. discovery_complaints — 版权/内容投诉
-- ------------------------------------------------------------
CREATE TABLE discovery_complaints (
  id                  TEXT PRIMARY KEY,
  content_id          TEXT NOT NULL REFERENCES discovery_contents(id) ON DELETE CASCADE,
  reporter_id         TEXT REFERENCES users(id) ON DELETE SET NULL,
  complaint_type      TEXT NOT NULL
                      CHECK (complaint_type IN ('copyright','inaccurate','outdated','spam','harassment','other')),
  reason              TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'open'
                      CHECK (status IN ('open','investigating','resolved','rejected','closed')),
  handling_action     TEXT,
  handled_by          TEXT REFERENCES users(id) ON DELETE SET NULL,
  handled_at          TEXT,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_discovery_complaints_status
  ON discovery_complaints (status, created_at DESC);
CREATE INDEX idx_discovery_complaints_content
  ON discovery_complaints (content_id);

-- ------------------------------------------------------------
-- 8. discovery_service_requests — 专业服务请求
-- ------------------------------------------------------------
CREATE TABLE discovery_service_requests (
  id                  TEXT PRIMARY KEY,
  content_id          TEXT NOT NULL REFERENCES discovery_contents(id) ON DELETE CASCADE,
  user_id             TEXT REFERENCES users(id) ON DELETE SET NULL,
  service_type        TEXT NOT NULL
                      CHECK (service_type IN ('diagnosis','implementation','consultation','other')),
  description         TEXT NOT NULL,
  contact             TEXT,
  status              TEXT NOT NULL DEFAULT 'new'
                      CHECK (status IN ('new','contacted','in_progress','completed','cancelled')),
  handler_id          TEXT REFERENCES users(id) ON DELETE SET NULL,
  handled_at          TEXT,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_discovery_service_requests_content
  ON discovery_service_requests (content_id);
CREATE INDEX idx_discovery_service_requests_status
  ON discovery_service_requests (status, created_at DESC);

-- ------------------------------------------------------------
-- 9. discovery_status_logs — 统一状态变更审计
-- ------------------------------------------------------------
CREATE TABLE discovery_status_logs (
  id                  TEXT PRIMARY KEY,
  content_id          TEXT NOT NULL REFERENCES discovery_contents(id) ON DELETE CASCADE,
  from_status         TEXT,
  to_status           TEXT NOT NULL,
  actor_id            TEXT REFERENCES users(id) ON DELETE SET NULL,
  action              TEXT NOT NULL,
  detail_json         TEXT,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_discovery_status_logs_content
  ON discovery_status_logs (content_id, created_at DESC);
CREATE INDEX idx_discovery_status_logs_action
  ON discovery_status_logs (action);
