-- ============================================================
-- SOLVE ONE · Migration 0019 — AI INSIGHT 1.0
-- ============================================================
-- 基线：0018_discovery_1_0_contents_publish_complaints.sql（已执行）
-- 新增 17 张表（全部 insight_ 前缀）：
--   1.  insight_categories        分类
--   2.  insight_tags              标签
--   3.  insight_authors           作者/编辑
--   4.  insight_topics            专题
--   5.  insight_articles          文章主表（含多语言 canonical）
--   6.  insight_article_tags      文章-标签多对多
--   7.  insight_topic_articles    专题-文章多对多
--   8.  insight_article_revisions 文章编辑版本
--   9.  insight_editorial_reviews 编辑部审核
--  10.  insight_sources           AI 采集源
--  11.  insight_discovery_items   AI 采集条目
--  12.  insight_ai_providers      AI 提供商
--  13.  insight_ai_processings    AI 生成记录
--  14.  insight_ad_slots          广告/赞助位
--  15.  insight_site_config       站点配置
--  16.  insight_analytics_daily   日度分析快照
-- 约束：不修改 0017/0018 已创建的表；Discovery 1.0 代码保留不动
-- ============================================================

PRAGMA foreign_keys = OFF;

-- ------------------------------------------------------------
-- 1. insight_categories
-- ------------------------------------------------------------
CREATE TABLE insight_categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_zh TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description_zh TEXT,
  description_en TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  icon TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_insight_categories_sort ON insight_categories(sort_order);

-- ------------------------------------------------------------
-- 2. insight_tags
-- ------------------------------------------------------------
CREATE TABLE insight_tags (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_zh TEXT NOT NULL,
  name_en TEXT NOT NULL,
  usage_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- ------------------------------------------------------------
-- 3. insight_authors
-- ------------------------------------------------------------
CREATE TABLE insight_authors (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  slug TEXT NOT NULL UNIQUE,
  display_name_zh TEXT NOT NULL,
  display_name_en TEXT NOT NULL,
  bio_zh TEXT,
  bio_en TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'editor',
  twitter_url TEXT,
  github_url TEXT,
  linkedin_url TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

-- ------------------------------------------------------------
-- 4. insight_topics
-- ------------------------------------------------------------
CREATE TABLE insight_topics (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title_zh TEXT NOT NULL,
  title_en TEXT NOT NULL,
  summary_zh TEXT,
  summary_en TEXT,
  cover_image TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  start_date TEXT,
  end_date TEXT,
  is_featured INTEGER NOT NULL DEFAULT 0,
  article_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_insight_topics_status ON insight_topics(status, is_featured, start_date DESC);

-- ------------------------------------------------------------
-- 5. insight_articles
-- ------------------------------------------------------------
CREATE TABLE insight_articles (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  lang TEXT NOT NULL CHECK(lang IN ('zh-CN','en')),
  category_id TEXT NOT NULL REFERENCES insight_categories(id),
  author_id TEXT NOT NULL REFERENCES insight_authors(id),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  body_markdown TEXT NOT NULL,
  body_html TEXT,
  canonical_id TEXT NOT NULL,
  cover_image TEXT,
  cover_caption TEXT,
  article_status TEXT NOT NULL DEFAULT 'drafted',
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_breaking INTEGER NOT NULL DEFAULT 0,
  reading_time_min INTEGER,
  word_count INTEGER,
  seo_title TEXT,
  seo_description TEXT,
  canonical_url TEXT,
  noindex INTEGER NOT NULL DEFAULT 0,
  view_count INTEGER NOT NULL DEFAULT 0,
  bookmark_count INTEGER NOT NULL DEFAULT 0,
  share_count INTEGER NOT NULL DEFAULT 0,
  primary_source TEXT,
  secondary_sources TEXT,
  topic_id TEXT REFERENCES insight_topics(id) ON DELETE SET NULL,
  published_at TEXT,
  scheduled_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  UNIQUE(lang, slug)
);
CREATE INDEX idx_articles_category_status ON insight_articles(category_id, article_status, published_at DESC);
CREATE INDEX idx_articles_lang_status ON insight_articles(lang, article_status, published_at DESC);
CREATE INDEX idx_articles_featured ON insight_articles(lang, article_status, is_featured, published_at DESC);
CREATE INDEX idx_articles_canonical ON insight_articles(canonical_id);
CREATE INDEX idx_articles_topic ON insight_articles(topic_id, article_status);

-- ------------------------------------------------------------
-- 6. insight_article_tags
-- ------------------------------------------------------------
CREATE TABLE insight_article_tags (
  article_id TEXT NOT NULL REFERENCES insight_articles(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES insight_tags(id) ON DELETE CASCADE,
  PRIMARY KEY(article_id, tag_id)
);
CREATE INDEX idx_article_tags_tag ON insight_article_tags(tag_id);

-- ------------------------------------------------------------
-- 7. insight_topic_articles
-- ------------------------------------------------------------
CREATE TABLE insight_topic_articles (
  topic_id TEXT NOT NULL REFERENCES insight_topics(id) ON DELETE CASCADE,
  article_id TEXT NOT NULL REFERENCES insight_articles(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(topic_id, article_id)
);

-- ------------------------------------------------------------
-- 8. insight_article_revisions
-- ------------------------------------------------------------
CREATE TABLE insight_article_revisions (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL REFERENCES insight_articles(id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL,
  title TEXT,
  summary TEXT,
  body_markdown TEXT,
  diff_summary TEXT,
  change_type TEXT NOT NULL,
  edited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  edited_at TEXT NOT NULL,
  UNIQUE(article_id, version_no)
);
CREATE INDEX idx_revisions_article ON insight_article_revisions(article_id, version_no DESC);

-- ------------------------------------------------------------
-- 9. insight_editorial_reviews
-- ------------------------------------------------------------
CREATE TABLE insight_editorial_reviews (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL REFERENCES insight_articles(id) ON DELETE CASCADE,
  review_type TEXT NOT NULL,
  decision TEXT NOT NULL,
  reviewer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  comment TEXT,
  reviewed_at TEXT NOT NULL
);
CREATE INDEX idx_reviews_article ON insight_editorial_reviews(article_id, reviewed_at DESC);

-- ------------------------------------------------------------
-- 10. insight_sources
-- ------------------------------------------------------------
CREATE TABLE insight_sources (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  name_zh TEXT,
  source_type TEXT NOT NULL,
  website_url TEXT NOT NULL,
  feed_url TEXT,
  api_endpoint TEXT,
  api_key_env TEXT,
  parser_type TEXT NOT NULL DEFAULT 'rss',
  enabled INTEGER NOT NULL DEFAULT 1,
  priority INTEGER NOT NULL DEFAULT 5,
  discovery_interval_min INTEGER NOT NULL DEFAULT 60,
  rate_limit_per_hour INTEGER NOT NULL DEFAULT 50,
  last_discovered_at TEXT,
  last_status TEXT,
  last_error TEXT,
  total_items INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_sources_enabled ON insight_sources(enabled, source_type);

-- ------------------------------------------------------------
-- 11. insight_discovery_items
-- ------------------------------------------------------------
CREATE TABLE insight_discovery_items (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES insight_sources(id),
  external_id TEXT,
  external_url TEXT NOT NULL,
  external_title TEXT,
  external_summary TEXT,
  external_author TEXT,
  external_published_at TEXT,
  collected_at TEXT NOT NULL,
  hash TEXT NOT NULL,
  discovery_status TEXT NOT NULL DEFAULT 'collected',
  promoted_article_id TEXT REFERENCES insight_articles(id) ON DELETE SET NULL,
  deduplicated_by TEXT,
  fetch_status TEXT,
  fetch_error TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_discovery_source_status ON insight_discovery_items(source_id, discovery_status);
CREATE INDEX idx_discovery_hash ON insight_discovery_items(hash);
CREATE INDEX idx_discovery_url ON insight_discovery_items(external_url);

-- ------------------------------------------------------------
-- 12. insight_ai_providers
-- ------------------------------------------------------------
CREATE TABLE insight_ai_providers (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  provider_type TEXT NOT NULL,
  api_endpoint TEXT NOT NULL,
  api_key_env TEXT NOT NULL,
  model_name TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  rate_limit_per_min INTEGER NOT NULL DEFAULT 60,
  cost_per_1k_tokens REAL NOT NULL DEFAULT 0.0,
  created_at TEXT NOT NULL
);

-- ------------------------------------------------------------
-- 13. insight_ai_processings
-- ------------------------------------------------------------
CREATE TABLE insight_ai_processings (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL REFERENCES insight_articles(id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL REFERENCES insight_ai_providers(id),
  processing_type TEXT NOT NULL,
  input_text TEXT,
  output_text TEXT,
  model_name TEXT,
  tokens_used INTEGER,
  cost_used REAL,
  user_confirmed INTEGER NOT NULL DEFAULT 0,
  replaced_by INTEGER NOT NULL DEFAULT 0,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_ai_processings_article ON insight_ai_processings(article_id, created_at DESC);

-- ------------------------------------------------------------
-- 14. insight_ad_slots
-- ------------------------------------------------------------
CREATE TABLE insight_ad_slots (
  id TEXT PRIMARY KEY,
  slot_key TEXT NOT NULL UNIQUE,
  slot_name_zh TEXT NOT NULL,
  slot_name_en TEXT NOT NULL,
  position TEXT NOT NULL,
  page_type TEXT NOT NULL,
  content TEXT,
  is_sponsored INTEGER NOT NULL DEFAULT 0,
  sponsor_name TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  start_at TEXT,
  end_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- ------------------------------------------------------------
-- 15. insight_site_config
-- ------------------------------------------------------------
CREATE TABLE insight_site_config (
  config_key TEXT PRIMARY KEY,
  config_value TEXT NOT NULL,
  config_type TEXT NOT NULL DEFAULT 'string',
  updated_by TEXT REFERENCES users(id),
  updated_at TEXT NOT NULL
);

-- ------------------------------------------------------------
-- 16. insight_analytics_daily
-- ------------------------------------------------------------
CREATE TABLE insight_analytics_daily (
  stat_date TEXT NOT NULL,
  article_id TEXT REFERENCES insight_articles(id) ON DELETE SET NULL,
  category_id TEXT REFERENCES insight_categories(id),
  topic_id TEXT REFERENCES insight_topics(id),
  page_path TEXT,
  views INTEGER NOT NULL DEFAULT 0,
  unique_views INTEGER NOT NULL DEFAULT 0,
  country TEXT,
  PRIMARY KEY(stat_date, page_path)
);
CREATE INDEX idx_analytics_date ON insight_analytics_daily(stat_date);
CREATE INDEX idx_analytics_article ON insight_analytics_daily(article_id, stat_date DESC);

PRAGMA foreign_keys = ON;
