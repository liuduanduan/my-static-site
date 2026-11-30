-- ============================================================
-- SOLVE ONE · Migration 0007 — verification_records + 验证约束
-- ============================================================
-- 规则：
-- - 方案作者不能验证自己的方案（INSERT 触发器强制）
-- - 同一验证者对同一方案仅一条记录（UNIQUE）
-- - solutions.status 要变为 'verified'，必须已存在至少一条
--   result='passed' 的验证记录（"明确依据"，点赞与采纳均不算）
-- ============================================================

PRAGMA foreign_keys = ON;

CREATE TABLE verification_records (
  id           TEXT PRIMARY KEY,
  solution_id  TEXT NOT NULL REFERENCES solutions(id) ON DELETE CASCADE,
  verifier_id  TEXT NOT NULL REFERENCES users(id),
  result       TEXT NOT NULL CHECK (result IN ('passed','failed')),
  notes        TEXT,
  evidence_url TEXT,                               -- R2 中的截图/日志等证据
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (solution_id, verifier_id)
);

CREATE INDEX idx_verification_solution ON verification_records (solution_id, result);
CREATE INDEX idx_verification_verifier ON verification_records (verifier_id);

-- 约束 1：不能验证自己的方案
CREATE TRIGGER trg_verification_not_self
BEFORE INSERT ON verification_records
FOR EACH ROW
WHEN (SELECT author_id FROM solutions WHERE id = NEW.solution_id) = NEW.verifier_id
BEGIN
  SELECT RAISE(ABORT, 'solution author cannot verify their own solution');
END;

-- 约束 2：方案标记 verified 必须有通过的验证记录
CREATE TRIGGER trg_solutions_verified_requires_record
BEFORE UPDATE OF status ON solutions
FOR EACH ROW
WHEN NEW.status = 'verified'
 AND NOT EXISTS (
   SELECT 1 FROM verification_records
   WHERE solution_id = NEW.id AND result = 'passed'
 )
BEGIN
  SELECT RAISE(ABORT, 'solution cannot be verified without a passed verification record');
END;
