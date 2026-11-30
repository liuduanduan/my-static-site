-- ============================================================
-- SOLVE ONE · Migration 0008 — notifications
-- ============================================================

PRAGMA foreign_keys = ON;

CREATE TABLE notifications (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- 接收者
  actor_id    TEXT REFERENCES users(id),                             -- 触发者（系统通知为空）
  type        TEXT NOT NULL,                                         -- solution.submitted / solution.verified / comment.replied ...
  target_type TEXT,
  target_id   TEXT,
  data        TEXT,                                                  -- JSON 附加信息
  read_at     TEXT,                                                  -- NULL = 未读
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_notifications_user_unread ON notifications (user_id, read_at, created_at DESC);
CREATE INDEX idx_notifications_created     ON notifications (created_at DESC);
