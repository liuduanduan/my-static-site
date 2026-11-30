-- ============================================================
-- SOLVE ONE · Migration 0006 — comments / votes / bookmarks
-- ============================================================
-- 规则：
-- - 评论可挂在 problem 下，也可挂在该 problem 的某个 solution 下
-- - 回复（parent_id）必须与父评论属于同一个 problem
-- - solution_id 非空时，该 solution 必须属于同一 problem
-- - votes / bookmarks 通过 UNIQUE 防止重复点赞、重复收藏
-- ============================================================

PRAGMA foreign_keys = ON;

CREATE TABLE comments (
  id                TEXT PRIMARY KEY,
  problem_id        TEXT NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  solution_id       TEXT REFERENCES solutions(id) ON DELETE CASCADE,
  author_id         TEXT NOT NULL REFERENCES users(id),
  parent_id         TEXT REFERENCES comments(id),
  body              TEXT NOT NULL CHECK (length(body) >= 1),
  original_language TEXT NOT NULL DEFAULT 'zh-CN',
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at        TEXT
);

CREATE INDEX idx_comments_problem  ON comments (problem_id, created_at);
CREATE INDEX idx_comments_solution ON comments (solution_id) WHERE solution_id IS NOT NULL;
CREATE INDEX idx_comments_parent   ON comments (parent_id) WHERE parent_id IS NOT NULL;
CREATE INDEX idx_comments_author   ON comments (author_id);

-- 回复必须与父评论同属一个问题
CREATE TRIGGER trg_comments_parent_same_problem
BEFORE INSERT ON comments
FOR EACH ROW
WHEN NEW.parent_id IS NOT NULL
 AND (SELECT problem_id FROM comments WHERE id = NEW.parent_id) IS NOT NEW.problem_id
BEGIN
  SELECT RAISE(ABORT, 'reply must belong to the same problem as its parent');
END;

-- 评论关联的 solution 必须属于同一 problem
CREATE TRIGGER trg_comments_solution_same_problem
BEFORE INSERT ON comments
FOR EACH ROW
WHEN NEW.solution_id IS NOT NULL
 AND (SELECT problem_id FROM solutions WHERE id = NEW.solution_id) IS NOT NEW.problem_id
BEGIN
  SELECT RAISE(ABORT, 'commented solution must belong to the same problem');
END;

CREATE TRIGGER trg_comments_touch_updated_at
AFTER UPDATE ON comments
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE comments SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id;
END;

CREATE TABLE votes (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('problem','solution','comment')),
  target_id   TEXT NOT NULL,
  value       INTEGER NOT NULL DEFAULT 1 CHECK (value IN (1,-1)),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, target_type, target_id)          -- 防重复点赞
);

CREATE INDEX idx_votes_target ON votes (target_type, target_id);
CREATE INDEX idx_votes_user   ON votes (user_id, created_at DESC);

CREATE TABLE bookmarks (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  problem_id TEXT NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, problem_id)                      -- 防重复收藏
);

CREATE INDEX idx_bookmarks_user ON bookmarks (user_id, created_at DESC);
