-- ============================================================
-- SOLVE ONE · Migration 0003 — categories / tags
-- ============================================================

PRAGMA foreign_keys = ON;

CREATE TABLE categories (
  id                TEXT PRIMARY KEY,
  slug              TEXT NOT NULL UNIQUE,
  name              TEXT NOT NULL,                  -- 默认显示名（英文）
  name_translations TEXT NOT NULL DEFAULT '{}',     -- JSON: {"zh-CN":"技术","ja":"技術",...}
  description       TEXT,
  sort_order        INTEGER NOT NULL DEFAULT 0,
  is_active         INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_categories_sort ON categories (sort_order, slug);

CREATE TABLE tags (
  id          TEXT PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_tags_name ON tags (name);
