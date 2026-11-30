-- ============================================================
-- SOLVE ONE · Migration 0016 — 阶段六至阶段九增量结构
-- ============================================================
-- 原则：
-- - 仅增量变更，不删除已有列或历史数据
-- - 复用 users / problems / solutions / comments / notifications / reports
-- - 所有约束以 SQLite 触发器或 UNIQUE/CHECK 落到数据库层
-- ============================================================

PRAGMA foreign_keys = ON;

-- ------------------------------------------------------------
-- 1. 用户中心：地区、资料可见性、账号状态
-- ------------------------------------------------------------
ALTER TABLE users ADD COLUMN location TEXT;

ALTER TABLE users ADD COLUMN profile_visibility TEXT NOT NULL
  DEFAULT '{"bio":true,"location":true,"contributions":true,"problems":true,"solutions":true}';

-- active：正常；suspended：暂停（保留数据，禁止登录与写操作）
ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'
  CHECK (status IN ('active', 'suspended'));

CREATE INDEX IF NOT EXISTS idx_users_status ON users (status, created_at);

-- ------------------------------------------------------------
-- 2. 问题配图（可选，单图）
-- ------------------------------------------------------------
ALTER TABLE problems ADD COLUMN image_url TEXT;

-- ------------------------------------------------------------
-- 3. 方案收藏（问题收藏已有 bookmarks 表，方案使用独立表以保持约束清晰）
-- ------------------------------------------------------------
CREATE TABLE solution_bookmarks (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  solution_id TEXT NOT NULL REFERENCES solutions(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, solution_id)
);

CREATE INDEX idx_solution_bookmarks_user ON solution_bookmarks (user_id, created_at DESC);

-- ------------------------------------------------------------
-- 4. 账号注销申请
-- ------------------------------------------------------------
CREATE TABLE account_deletion_requests (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason       TEXT,
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'cancelled', 'completed')),
  note         TEXT,
  processed_by TEXT REFERENCES users(id),
  processed_at TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_deletion_requests_status ON account_deletion_requests (status, created_at DESC);
CREATE UNIQUE INDEX idx_deletion_requests_pending
  ON account_deletion_requests (user_id) WHERE status = 'pending';

-- ------------------------------------------------------------
-- 5. 贡献事件（真实业务事件驱动；唯一键防止重复发放）
-- ------------------------------------------------------------
CREATE TABLE contribution_events (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type  TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id   TEXT NOT NULL,
  points      INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, event_type, target_type, target_id)
);

CREATE INDEX idx_contribution_events_user ON contribution_events (user_id, created_at DESC);
CREATE INDEX idx_contribution_events_type ON contribution_events (event_type, created_at DESC);

-- 事件本身不可篡改；允许随父记录级联删除，便于账号注销与测试数据清理。
CREATE TRIGGER trg_contribution_events_no_update
BEFORE UPDATE ON contribution_events
BEGIN
  SELECT RAISE(ABORT, 'contribution events are immutable');
END;

-- ------------------------------------------------------------
-- 6. 上传元数据（R2 对象与 D1 元数据一一对应）
-- ------------------------------------------------------------
CREATE TABLE uploads (
  id            TEXT PRIMARY KEY,
  owner_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL CHECK (kind IN ('avatar', 'problem_image', 'solution_evidence')),
  object_key    TEXT NOT NULL UNIQUE,
  mime_type     TEXT NOT NULL,
  size_bytes    INTEGER NOT NULL CHECK (size_bytes > 0),
  original_name TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at    TEXT
);

CREATE INDEX idx_uploads_owner ON uploads (owner_id, created_at DESC);
CREATE INDEX idx_uploads_kind ON uploads (kind, created_at DESC);

-- ------------------------------------------------------------
-- 7. AI 调用审计与费用统计（不含任何 Prompt 正文或密钥）
-- ------------------------------------------------------------
CREATE TABLE ai_usage_logs (
  id            TEXT PRIMARY KEY,
  user_id       TEXT REFERENCES users(id) ON DELETE SET NULL,
  feature       TEXT NOT NULL,
  model         TEXT,
  status        TEXT NOT NULL CHECK (status IN ('success', 'error', 'blocked')),
  tokens_input  INTEGER NOT NULL DEFAULT 0,
  tokens_output INTEGER NOT NULL DEFAULT 0,
  error_code    TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_ai_usage_user ON ai_usage_logs (user_id, created_at DESC);
CREATE INDEX idx_ai_usage_feature ON ai_usage_logs (feature, created_at DESC);

-- ------------------------------------------------------------
-- 8. 通知未读查询索引
-- ------------------------------------------------------------
CREATE INDEX idx_notifications_unread
  ON notifications (user_id, created_at DESC) WHERE read_at IS NULL;

-- ------------------------------------------------------------
-- 9. 举报处理备注
-- ------------------------------------------------------------
ALTER TABLE reports ADD COLUMN resolution_note TEXT;

CREATE INDEX IF NOT EXISTS idx_reports_reporter ON reports (reporter_id, created_at DESC);
