-- ============================================================
-- SOLVE ONE · Migration 0009 — reports / reputation_logs
-- ============================================================
-- 规则：
-- - reputation_logs 是不可变审计日志（禁止 UPDATE/DELETE）
-- - users.reputation 只能由 reputation_logs 的 AFTER INSERT 触发器累加；
--   任何直接 UPDATE users.reputation 的语句都会被守卫触发器拒绝
-- - 举报处理状态：pending / resolved / dismissed
-- ============================================================

PRAGMA foreign_keys = ON;

CREATE TABLE reports (
  id          TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES users(id),
  target_type TEXT NOT NULL CHECK (target_type IN ('problem','solution','comment','user')),
  target_id   TEXT NOT NULL,
  reason      TEXT NOT NULL,
  details     TEXT,
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending','resolved','dismissed')),
  resolved_by TEXT REFERENCES users(id),
  resolved_at TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_reports_status ON reports (status, created_at DESC);
CREATE INDEX idx_reports_target ON reports (target_type, target_id);

CREATE TABLE reputation_logs (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta       INTEGER NOT NULL CHECK (delta <> 0),
  reason      TEXT NOT NULL,                       -- solution.verified / problem.solved / report.abuse ...
  actor_id    TEXT REFERENCES users(id),           -- 操作者；系统自动加分为空
  target_type TEXT,
  target_id   TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_reputation_logs_user ON reputation_logs (user_id, created_at DESC);

-- 不可变
CREATE TRIGGER trg_reputation_logs_no_update
BEFORE UPDATE ON reputation_logs
BEGIN
  SELECT RAISE(ABORT, 'reputation_logs are immutable');
END;

CREATE TRIGGER trg_reputation_logs_no_delete
BEFORE DELETE ON reputation_logs
BEGIN
  SELECT RAISE(ABORT, 'reputation_logs are immutable');
END;

-- 守卫：仅当 _reputation_guard 中存在放行记录时允许修改 reputation
CREATE TRIGGER trg_users_reputation_guard
BEFORE UPDATE OF reputation ON users
FOR EACH ROW
WHEN NOT EXISTS (SELECT 1 FROM _reputation_guard WHERE id = 1)
BEGIN
  SELECT RAISE(ABORT, 'reputation can only be changed via reputation_logs');
END;

-- 积分日志写入后自动累加到 users.reputation（先放行、后清除）
CREATE TRIGGER trg_reputation_logs_apply
AFTER INSERT ON reputation_logs
BEGIN
  INSERT INTO _reputation_guard (id) VALUES (1);
  UPDATE users
     SET reputation = reputation + NEW.delta
   WHERE id = NEW.user_id;
  DELETE FROM _reputation_guard WHERE id = 1;
END;
