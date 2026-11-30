-- ============================================================
-- SOLVE ONE · Migration 0002 — users / sessions
-- ============================================================
-- 规则：
-- - UUID 以 TEXT 存储（应用层生成，如 crypto.randomUUID()）
-- - 所有时间为 UTC ISO8601 文本
-- - role 仅允许 user / moderator / admin，且只能由服务端业务逻辑修改；
--   任何 role 变更都会被写入 audit_logs（见 0010 触发器）
-- - reputation 不允许直接 UPDATE，只能经 reputation_logs 累加（见 0009）
-- ============================================================

PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id                 TEXT PRIMARY KEY,
  username           TEXT NOT NULL COLLATE NOCASE UNIQUE,
  email              TEXT NOT NULL,
  email_normalized   TEXT NOT NULL UNIQUE,          -- lower(trim(email))，应用层写入
  password_hash      TEXT NOT NULL,                 -- Argon2id（阶段 3 接入）；seed 用户为 scrypt
  display_name       TEXT NOT NULL,
  avatar_url         TEXT,
  bio                TEXT,
  role               TEXT NOT NULL DEFAULT 'user'
                     CHECK (role IN ('user','moderator','admin')),
  reputation         INTEGER NOT NULL DEFAULT 0 CHECK (reputation >= 0),
  locale             TEXT NOT NULL DEFAULT 'zh-CN',
  email_verified_at  TEXT,                          -- NULL 表示未验证
  last_login_at      TEXT,
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at         TEXT                           -- 软删除
);

CREATE INDEX idx_users_email_normalized ON users (email_normalized);
CREATE INDEX idx_users_reputation       ON users (reputation DESC);
CREATE INDEX idx_users_created          ON users (created_at DESC);
CREATE INDEX idx_users_not_deleted      ON users (deleted_at) WHERE deleted_at IS NULL;

-- 会话：token 只存哈希，不存明文；不记录 IP（隐私）。
CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,                 -- sha-256(token)
  csrf_token  TEXT NOT NULL,                        -- 双重提交 Cookie 校验用
  user_agent  TEXT,
  expires_at  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  revoked_at  TEXT
);

CREATE INDEX idx_sessions_user    ON sessions (user_id);
CREATE INDEX idx_sessions_expires ON sessions (expires_at);

-- updated_at 自动更新（users）
CREATE TRIGGER trg_users_touch_updated_at
AFTER UPDATE ON users
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE users SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id;
END;
