-- ============================================================
-- SOLVE ONE · Migration 0001 — 基础设施
-- ============================================================
-- - 启用外键约束（D1 默认已开启，此处显式声明保证一致性）
-- - schema_meta：迁移/环境元数据
-- - audit_logs：管理员与敏感操作审计（不可变）
-- - _reputation_guard：积分变更守卫（见 0009）
-- 说明：SQLite 不支持加载扩展，本文件不包含任何扩展安装语句。
-- ============================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_meta (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

INSERT OR IGNORE INTO schema_meta (key, value) VALUES
  ('app', 'SOLVE ONE'),
  ('schema_version', '2'),
  ('initialized_at', strftime('%Y-%m-%dT%H:%M:%fZ','now'));

-- 审计日志：管理员操作、角色变更等敏感行为。
-- 只允许 INSERT，禁止 UPDATE / DELETE（见下方触发器）。
CREATE TABLE audit_logs (
  id          TEXT PRIMARY KEY,
  actor_id    TEXT,                       -- 操作者用户 id；系统行为可为空
  action      TEXT NOT NULL,              -- 如 user.role_changed / report.resolved
  target_type TEXT,
  target_id   TEXT,
  detail      TEXT,                       -- JSON 字符串，存变更前后值等
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_audit_logs_actor   ON audit_logs (actor_id, created_at DESC);
CREATE INDEX idx_audit_logs_target  ON audit_logs (target_type, target_id);
CREATE INDEX idx_audit_logs_created ON audit_logs (created_at DESC);

CREATE TRIGGER trg_audit_logs_no_update
BEFORE UPDATE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs are immutable');
END;

CREATE TRIGGER trg_audit_logs_no_delete
BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs are immutable');
END;

-- 积分守卫：单行表。仅当该行存在时，users.reputation 才允许被更新。
-- 由 reputation_logs 的 AFTER INSERT 触发器写入/清除（见 0009）。
CREATE TABLE _reputation_guard (
  id INTEGER PRIMARY KEY CHECK (id = 1)
);
