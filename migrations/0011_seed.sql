-- ============================================================
-- SOLVE ONE · Seed — 分类 / 标签
-- ============================================================
-- 本迁移会在所有环境（含生产）执行，因此只包含非敏感的公开基础数据。
-- 严禁在此写入任何测试账号、默认密码或管理员账号：
-- 生产数据库的账号必须由真实注册流程创建，角色由管理员在后台分配。
-- 测试所需用户由测试脚本自行创建并清理。
-- ============================================================

PRAGMA foreign_keys = ON;

-- ---------- 分类 ----------
INSERT OR IGNORE INTO categories (id, slug, name, name_translations, description, sort_order) VALUES
  ('cat-technology', 'technology', 'Technology',
   '{"zh-CN":"技术","ja":"技術","ko":"기술","vi":"Công nghệ","es":"Tecnología"}',
   'Programming, infrastructure, tools', 1),
  ('cat-life', 'life', 'Life',
   '{"zh-CN":"生活","ja":"生活","ko":"생활","vi":"Đời sống","es":"Vida"}',
   'Everyday life problems', 2),
  ('cat-work', 'work', 'Work & Career',
   '{"zh-CN":"职场","ja":"仕事","ko":"커리어","vi":"Công việc","es":"Trabajo"}',
   'Career, teamwork, remote work', 3),
  ('cat-study', 'study', 'Study & Learning',
   '{"zh-CN":"学习","ja":"学習","ko":"학습","vi":"Học tập","es":"Estudio"}',
   'Learning methods and resources', 4);

-- ---------- 标签 ----------
INSERT OR IGNORE INTO tags (id, slug, name, description) VALUES
  ('tag-vue',        'vue',         'Vue.js',        'Vue 3 / Vite ecosystem'),
  ('tag-cloudflare', 'cloudflare',  'Cloudflare',    'Workers / D1 / R2'),
  ('tag-remote',     'remote-work', 'Remote Work',   'Async collaboration'),
  ('tag-health',     'health',      'Health',        'Physical and mental health'),
  ('tag-productivity','productivity','Productivity', 'Tools and workflows');
