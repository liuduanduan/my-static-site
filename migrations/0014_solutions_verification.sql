-- ============================================================
-- SOLVE ONE · Migration 0014 — 阶段五：方案完整能力与独立验证
-- ============================================================
-- 原则：
-- - 仅增量变更，不删除业务数据
-- - 保留 0005 / 0007 已有约束，并在其基础上收紧
-- - 验证记录保留历史：除平台审核字段外不可修改、不可删除
-- - 用户提交的验证结果 != 平台确认的验证结果
-- ============================================================

PRAGMA foreign_keys = ON;

-- ------------------------------------------------------------
-- 1. solutions：标题与结构化步骤（可空，兼容历史数据）
-- ------------------------------------------------------------
ALTER TABLE solutions ADD COLUMN title TEXT;
ALTER TABLE solutions ADD COLUMN steps TEXT; -- JSON 字符串数组

-- ------------------------------------------------------------
-- 2. verification_records 重建（SQLite 无法修改 CHECK）
--    新增：部分成功、操作过程、验证环境、平台审核状态
-- ------------------------------------------------------------
CREATE TABLE verification_records_new (
  id              TEXT PRIMARY KEY,
  solution_id     TEXT NOT NULL REFERENCES solutions(id) ON DELETE CASCADE,
  verifier_id     TEXT NOT NULL REFERENCES users(id),
  result          TEXT NOT NULL CHECK (result IN ('passed','failed','partial')),
  notes           TEXT,
  process         TEXT,                            -- 实际操作过程
  environment     TEXT,                            -- 验证环境 / 适用条件
  evidence_url    TEXT,                            -- 证据链接
  platform_status TEXT NOT NULL DEFAULT 'submitted'
                  CHECK (platform_status IN ('submitted','confirmed','rejected')),
  reviewed_by     TEXT REFERENCES users(id),
  reviewed_at     TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (solution_id, verifier_id)
);

INSERT INTO verification_records_new
  (id, solution_id, verifier_id, result, notes, evidence_url, created_at)
SELECT id, solution_id, verifier_id, result, notes, evidence_url, created_at
FROM verification_records;

-- 先移除依赖 verification_records 的旧触发器，避免重建表时触发体校验失败。
DROP TRIGGER IF EXISTS trg_solutions_verified_requires_record;

DROP TABLE verification_records;
ALTER TABLE verification_records_new RENAME TO verification_records;

CREATE INDEX idx_verification_solution ON verification_records (solution_id, result);
CREATE INDEX idx_verification_verifier ON verification_records (verifier_id);
CREATE INDEX idx_verification_platform ON verification_records (platform_status, created_at DESC);

-- 约束 1：方案作者不能验证自己的方案（保留 0007 规则）
CREATE TRIGGER trg_verification_not_self
BEFORE INSERT ON verification_records
FOR EACH ROW
WHEN (SELECT author_id FROM solutions WHERE id = NEW.solution_id) = NEW.verifier_id
BEGIN
  SELECT RAISE(ABORT, 'solution author cannot verify their own solution');
END;

-- 约束 2：问题作者不能验证自己问题下的方案
CREATE TRIGGER trg_verification_not_problem_author
BEFORE INSERT ON verification_records
FOR EACH ROW
WHEN EXISTS (
  SELECT 1
  FROM solutions s
  JOIN problems p ON p.id = s.problem_id
  WHERE s.id = NEW.solution_id AND p.author_id = NEW.verifier_id
)
BEGIN
  SELECT RAISE(ABORT, 'problem author cannot verify a solution to their own problem');
END;

-- 约束 3：验证记录内容不可篡改（仅允许平台审核字段变更）
CREATE TRIGGER trg_verification_records_immutable
BEFORE UPDATE ON verification_records
FOR EACH ROW
WHEN NEW.id IS NOT OLD.id
  OR NEW.solution_id IS NOT OLD.solution_id
  OR NEW.verifier_id IS NOT OLD.verifier_id
  OR NEW.result IS NOT OLD.result
  OR NEW.notes IS NOT OLD.notes
  OR NEW.process IS NOT OLD.process
  OR NEW.environment IS NOT OLD.environment
  OR NEW.evidence_url IS NOT OLD.evidence_url
  OR NEW.created_at IS NOT OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'verification records are immutable; only platform review fields may change');
END;

-- 约束 4：平台审核只能发生一次
CREATE TRIGGER trg_verification_review_once
BEFORE UPDATE OF platform_status ON verification_records
FOR EACH ROW
WHEN OLD.platform_status <> 'submitted'
BEGIN
  SELECT RAISE(ABORT, 'verification record has already been reviewed');
END;

-- 约束 5：审核状态与审核元数据必须一致
CREATE TRIGGER trg_verification_review_metadata
BEFORE UPDATE OF platform_status, reviewed_by, reviewed_at ON verification_records
FOR EACH ROW
WHEN (NEW.platform_status = 'submitted'
      AND (NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL))
  OR (NEW.platform_status <> 'submitted'
      AND (NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL))
BEGIN
  SELECT RAISE(ABORT, 'review metadata is required for reviewed verification records');
END;

-- 约束 6：禁止删除验证历史
CREATE TRIGGER trg_verification_records_no_delete
BEFORE DELETE ON verification_records
BEGIN
  SELECT RAISE(ABORT, 'verification records are immutable');
END;

-- ------------------------------------------------------------
-- 3. 方案 verified 只认可“平台确认的通过记录”
-- ------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_solutions_verified_requires_record;

CREATE TRIGGER trg_solutions_verified_requires_record
BEFORE UPDATE OF status ON solutions
FOR EACH ROW
WHEN NEW.status = 'verified'
 AND NOT EXISTS (
   SELECT 1 FROM verification_records
   WHERE solution_id = NEW.id
     AND result = 'passed'
     AND platform_status = 'confirmed'
 )
BEGIN
  SELECT RAISE(ABORT, 'solution cannot be verified without a confirmed passed verification record');
END;

CREATE TRIGGER trg_solutions_verified_requires_record_insert
BEFORE INSERT ON solutions
FOR EACH ROW
WHEN NEW.status = 'verified'
 AND NOT EXISTS (
   SELECT 1 FROM verification_records
   WHERE solution_id = NEW.id
     AND result = 'passed'
     AND platform_status = 'confirmed'
 )
BEGIN
  SELECT RAISE(ABORT, 'solution cannot be verified without a confirmed passed verification record');
END;

-- ------------------------------------------------------------
-- 4. solved 必须基于“被采纳方案 + 平台确认通过验证”
--    保留 0005 的“必须存在采纳方案”触发器。
-- ------------------------------------------------------------
CREATE TRIGGER trg_problems_solved_requires_verified_solution
BEFORE UPDATE OF status ON problems
FOR EACH ROW
WHEN NEW.status = 'solved'
 AND (
   NEW.accepted_solution_id IS NULL
   OR NOT EXISTS (
     SELECT 1
     FROM solutions s
     JOIN verification_records v ON v.solution_id = s.id
     WHERE s.id = NEW.accepted_solution_id
       AND s.problem_id = NEW.id
       AND s.deleted_at IS NULL
       AND v.result = 'passed'
       AND v.platform_status = 'confirmed'
   )
 )
BEGIN
  SELECT RAISE(ABORT, 'problem cannot be solved without an accepted solution verified by the platform');
END;

CREATE TRIGGER trg_problems_solved_requires_verified_solution_insert
BEFORE INSERT ON problems
FOR EACH ROW
WHEN NEW.status = 'solved'
 AND (
   NEW.accepted_solution_id IS NULL
   OR NOT EXISTS (
     SELECT 1
     FROM solutions s
     JOIN verification_records v ON v.solution_id = s.id
     WHERE s.id = NEW.accepted_solution_id
       AND s.problem_id = NEW.id
       AND s.deleted_at IS NULL
       AND v.result = 'passed'
       AND v.platform_status = 'confirmed'
   )
 )
BEGIN
  SELECT RAISE(ABORT, 'problem cannot be solved without an accepted solution verified by the platform');
END;
