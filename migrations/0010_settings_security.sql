-- ============================================================
-- SOLVE ONE · Migration 0010 — user_settings + 安全相关触发器
-- ============================================================
-- - user_settings：语言/主题/通知偏好（登录后语言同步到此表）
-- - users.role 变更审计：任何 role 修改都写入 audit_logs
--   （"谁能修改 role" 由服务端业务逻辑强制，普通用户永不可改自己角色）
-- ============================================================

PRAGMA foreign_keys = ON;

CREATE TABLE user_settings (
  user_id             TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  locale              TEXT NOT NULL DEFAULT 'zh-CN',
  theme               TEXT NOT NULL DEFAULT 'system'
                      CHECK (theme IN ('light','dark','system')),
  email_notifications INTEGER NOT NULL DEFAULT 1 CHECK (email_notifications IN (0,1)),
  push_notifications  INTEGER NOT NULL DEFAULT 1 CHECK (push_notifications IN (0,1)),
  preferences         TEXT NOT NULL DEFAULT '{}',   -- JSON 扩展位
  updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TRIGGER trg_user_settings_touch_updated_at
AFTER UPDATE ON user_settings
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE user_settings SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id = NEW.user_id;
END;

-- 新用户自动创建默认设置
CREATE TRIGGER trg_users_default_settings
AFTER INSERT ON users
BEGIN
  INSERT INTO user_settings (user_id, locale) VALUES (NEW.id, NEW.locale);
END;

-- 角色变更审计
CREATE TRIGGER trg_users_role_audit
AFTER UPDATE OF role ON users
FOR EACH ROW
WHEN NEW.role <> OLD.role
BEGIN
  INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, detail)
  VALUES (
    lower(hex(randomblob(16))),
    NULL,                              -- actor_id 由应用层在变更时另行补充记录
    'user.role_changed',
    'user',
    NEW.id,
    json_object('from', OLD.role, 'to', NEW.role)
  );
END;
