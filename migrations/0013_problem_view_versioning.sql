-- Migration 0013 — 浏览量更新不再改变问题内容版本。
-- updated_at 用于乐观并发控制，仅在业务字段更新时由服务层显式推进。
DROP TRIGGER IF EXISTS trg_problems_touch_updated_at;

CREATE TRIGGER trg_problems_touch_updated_at
AFTER UPDATE OF author_id, category_id, title, body, original_language,
                status, accepted_solution_id, deleted_at ON problems
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE problems
  SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
  WHERE id = NEW.id;
END;
