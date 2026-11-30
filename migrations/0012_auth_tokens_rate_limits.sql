-- ============================================================
-- SOLVE ONE · Migration 0012 — 邮箱验证、密码重置与认证限流
-- ============================================================
-- 仅增量新增表，不修改现有表和触发器。
-- 所有令牌均为高强度随机值，数据库只保存 SHA-256 哈希。
-- auth_rate_limits 只保存 HMAC/SHA-256 后的限流键，不保存原始 IP。
-- ============================================================

PRAGMA foreign_keys = ON;

CREATE TABLE email_verification_tokens (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TEXT NOT NULL,
  used_at     TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_email_verification_user ON email_verification_tokens (user_id, created_at DESC);
CREATE INDEX idx_email_verification_expiry ON email_verification_tokens (expires_at);

CREATE TABLE password_reset_tokens (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TEXT NOT NULL,
  used_at     TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_password_reset_user ON password_reset_tokens (user_id, created_at DESC);
CREATE INDEX idx_password_reset_expiry ON password_reset_tokens (expires_at);

CREATE TABLE auth_rate_limits (
  key_hash     TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL CHECK (count >= 0),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_auth_rate_limits_updated ON auth_rate_limits (updated_at);
