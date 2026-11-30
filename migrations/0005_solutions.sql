-- ============================================================
-- SOLVE ONE · Migration 0005 — solutions + 采纳约束
-- ============================================================
-- 规则：
-- - 解决方案状态：proposed / testing / verified / failed
-- - problems.accepted_solution_id 必须指向属于该问题的 solution（触发器强制）
-- - 采纳 != 独立验证：本文件不做任何"采纳即验证"的联动
-- - problems.status='solved' 必须先有 accepted_solution_id（明确依据）
-- - solutions.status='verified' 的约束在 0007（依赖 verification_records）
-- ============================================================

PRAGMA foreign_keys = ON;

CREATE TABLE solutions (
  id                 TEXT PRIMARY KEY,
  problem_id         TEXT NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  author_id          TEXT NOT NULL REFERENCES users(id),
  body               TEXT NOT NULL CHECK (length(body) >= 10),
  original_language  TEXT NOT NULL DEFAULT 'zh-CN',
  status             TEXT NOT NULL DEFAULT 'proposed'
                     CHECK (status IN ('proposed','testing','verified','failed')),
  accepted_at        TEXT,                         -- 被问题作者采纳的时间
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at         TEXT
);

CREATE INDEX idx_solutions_problem ON solutions (problem_id, created_at DESC);
CREATE INDEX idx_solutions_author  ON solutions (author_id);
CREATE INDEX idx_solutions_status  ON solutions (status);
CREATE INDEX idx_solutions_active  ON solutions (problem_id) WHERE deleted_at IS NULL;

-- problems 增加采纳字段（此时 solutions 已存在，可安全建外键）
ALTER TABLE problems ADD COLUMN accepted_solution_id TEXT REFERENCES solutions(id);
CREATE INDEX idx_problems_accepted ON problems (accepted_solution_id);

-- 约束 1：采纳的方案必须属于该问题
CREATE TRIGGER trg_problems_accept_belongs_update
BEFORE UPDATE OF accepted_solution_id ON problems
FOR EACH ROW
WHEN NEW.accepted_solution_id IS NOT NULL
 AND (SELECT problem_id FROM solutions WHERE id = NEW.accepted_solution_id) IS NOT NEW.id
BEGIN
  SELECT RAISE(ABORT, 'accepted solution must belong to this problem');
END;

CREATE TRIGGER trg_problems_accept_belongs_insert
BEFORE INSERT ON problems
FOR EACH ROW
WHEN NEW.accepted_solution_id IS NOT NULL
 AND (SELECT problem_id FROM solutions WHERE id = NEW.accepted_solution_id) IS NOT NEW.id
BEGIN
  SELECT RAISE(ABORT, 'accepted solution must belong to this problem');
END;

-- 约束 2：标记 solved 必须有采纳方案作为依据
CREATE TRIGGER trg_problems_solved_requires_accepted
BEFORE UPDATE OF status ON problems
FOR EACH ROW
WHEN NEW.status = 'solved' AND NEW.accepted_solution_id IS NULL
BEGIN
  SELECT RAISE(ABORT, 'problem cannot be solved without an accepted solution');
END;

CREATE TRIGGER trg_solutions_touch_updated_at
AFTER UPDATE ON solutions
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE solutions SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id;
END;
