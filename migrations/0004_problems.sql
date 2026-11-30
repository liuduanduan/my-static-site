-- ============================================================
-- SOLVE ONE · Migration 0004 — problems / problem_tags / translations
-- ============================================================
-- 注意：
-- - problems.accepted_solution_id 在 0005 中通过 ALTER TABLE 添加，
--   因为 solutions 表在 problems 之后创建（避免循环建表依赖）。
-- - original_language 保留用户发布时的原始语言；翻译永不覆盖原文，
--   翻译内容存于 translations 表。
-- ============================================================

PRAGMA foreign_keys = ON;

CREATE TABLE problems (
  id                 TEXT PRIMARY KEY,
  author_id          TEXT NOT NULL REFERENCES users(id),
  category_id        TEXT REFERENCES categories(id),
  title              TEXT NOT NULL CHECK (length(title) BETWEEN 5 AND 300),
  body               TEXT NOT NULL CHECK (length(body) >= 10),
  original_language  TEXT NOT NULL DEFAULT 'zh-CN',
  status             TEXT NOT NULL DEFAULT 'open'
                     CHECK (status IN ('open','in_progress','solved','unresolved')),
  views_count        INTEGER NOT NULL DEFAULT 0 CHECK (views_count >= 0),
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at         TEXT
);

CREATE INDEX idx_problems_author    ON problems (author_id);
CREATE INDEX idx_problems_category  ON problems (category_id);
CREATE INDEX idx_problems_status    ON problems (status, created_at DESC);
CREATE INDEX idx_problems_created   ON problems (created_at DESC);
CREATE INDEX idx_problems_active    ON problems (status, created_at DESC) WHERE deleted_at IS NULL;

CREATE TABLE problem_tags (
  problem_id TEXT NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  tag_id     TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (problem_id, tag_id)
);

CREATE INDEX idx_problem_tags_tag ON problem_tags (tag_id);

-- 翻译关联：对 problem / solution / comment 的 title/body 提供翻译。
-- is_machine=1 表示机器翻译，前端必须标注；status=failed 时回退原文。
CREATE TABLE translations (
  id            TEXT PRIMARY KEY,
  target_type   TEXT NOT NULL CHECK (target_type IN ('problem','solution','comment')),
  target_id     TEXT NOT NULL,
  field         TEXT NOT NULL DEFAULT 'body' CHECK (field IN ('title','body')),
  source_locale TEXT NOT NULL,
  target_locale TEXT NOT NULL,
  content       TEXT NOT NULL,
  is_machine    INTEGER NOT NULL DEFAULT 1 CHECK (is_machine IN (0,1)),
  status        TEXT NOT NULL DEFAULT 'completed'
                CHECK (status IN ('pending','completed','failed')),
  translator    TEXT,                            -- 模型/引擎名，如 'workers-ai:m2m100'
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (target_type, target_id, field, target_locale)
);

CREATE INDEX idx_translations_target ON translations (target_type, target_id);

CREATE TRIGGER trg_problems_touch_updated_at
AFTER UPDATE ON problems
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE problems SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id;
END;
