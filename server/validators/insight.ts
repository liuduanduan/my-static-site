/**
 * AI INSIGHT — Zod Validators
 * Migration 0019+
 */

import { z } from 'zod'

// ============ 文章 ============

export const articleCreateSchema = z.object({
  slug: z.string().trim().min(1).max(200).regex(/^[a-z0-9-_]+$/),
  lang: z.enum(['zh-CN', 'en']),
  category_id: z.string().uuid(),
  author_id: z.string().uuid(),
  title: z.string().trim().min(1).max(300),
  summary: z.string().trim().min(1).max(500),
  body_markdown: z.string().min(1),
  body_html: z.string().optional(),
  canonical_id: z.string().uuid().optional(),
  cover_image: z.string().trim().url().optional(),
  cover_caption: z.string().max(200).optional(),
  topic_id: z.string().uuid().optional(),
  primary_source: z.string().max(500).optional(),
  secondary_sources: z.string().optional(),
  reading_time_min: z.number().int().positive().optional(),
  word_count: z.number().int().positive().optional(),
  seo_title: z.string().max(200).optional(),
  seo_description: z.string().max(500).optional(),
  published_at: z.string().datetime().optional(),
}).strict()

export const articleUpdateSchema = articleCreateSchema.partial().strict().refine(
  (input) => Object.values(input).some((v) => v !== undefined),
  { message: 'At least one field is required' },
)

export const articleStatusChangeSchema = z.object({
  note: z.string().max(1000).optional(),
  reason: z.string().max(500).optional(),
}).strict()

export const articleListQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(12),
  lang: z.enum(['zh-CN', 'en']).optional(),
  category_id: z.string().uuid().optional(),
  topic_id: z.string().uuid().optional(),
  author_id: z.string().uuid().optional(),
  article_status: z.enum(['drafted', 'fact_check', 'reviewed', 'published', 'updated', 'withdrawn']).optional(),
  is_featured: z.coerce.number().int().optional(),
  is_breaking: z.coerce.number().int().optional(),
  q: z.string().trim().max(200).optional(),
  sort: z.enum(['published_at', 'created_at', 'view_count']).default('published_at'),
}).strict()

export const articlePublishSchema = z.object({
  scheduled_at: z.string().datetime().optional(),
}).strict()

// ============ 栏目 / 标签 / 作者 ============

export const categoryCreateSchema = z.object({
  slug: z.string().trim().min(1).max(100).regex(/^[a-z0-9-_]+$/),
  name_zh: z.string().trim().min(1).max(100),
  name_en: z.string().trim().min(1).max(100),
  description_zh: z.string().max(1000).optional(),
  description_en: z.string().max(1000).optional(),
  sort_order: z.number().int().default(0),
  icon: z.string().max(50).optional(),
}).strict()

export const categoryUpdateSchema = categoryCreateSchema.partial().strict()

export const tagCreateSchema = z.object({
  slug: z.string().trim().min(1).max(100).regex(/^[a-z0-9-_]+$/),
  name_zh: z.string().trim().min(1).max(50),
  name_en: z.string().trim().min(1).max(50),
}).strict()

export const tagUpdateSchema = tagCreateSchema.partial().strict()

export const authorCreateSchema = z.object({
  slug: z.string().trim().min(1).max(100).regex(/^[a-z0-9-_]+$/),
  display_name_zh: z.string().trim().min(1).max(100),
  display_name_en: z.string().trim().min(1).max(100),
  bio_zh: z.string().max(2000).optional(),
  bio_en: z.string().max(2000).optional(),
  avatar_url: z.string().trim().url().optional(),
  role: z.enum(['editor', 'guest', 'analyst']).default('editor'),
  twitter_url: z.string().trim().url().optional(),
  github_url: z.string().trim().url().optional(),
  linkedin_url: z.string().trim().url().optional(),
  user_id: z.string().uuid().optional(),
}).strict()

export const authorUpdateSchema = authorCreateSchema.partial().strict()

export const topicCreateSchema = z.object({
  slug: z.string().trim().min(1).max(100).regex(/^[a-z0-9-_]+$/),
  title_zh: z.string().trim().min(1).max(200),
  title_en: z.string().trim().min(1).max(200),
  summary_zh: z.string().max(2000).optional(),
  summary_en: z.string().max(2000).optional(),
  cover_image: z.string().trim().url().optional(),
  status: z.enum(['active', 'archived', 'featured']).default('active'),
  start_date: z.string().date().optional(),
  end_date: z.string().date().optional(),
  is_featured: z.boolean().default(false),
}).strict()

export const topicUpdateSchema = topicCreateSchema.partial().strict()

// ============ 信息源 ============

export const sourceCreateSchema = z.object({
  slug: z.string().trim().min(1).max(100).regex(/^[a-z0-9-_]+$/),
  name: z.string().trim().min(1).max(200),
  name_zh: z.string().max(200).optional(),
  source_type: z.enum(['rss', 'api', 'blog', 'official_news', 'arxiv']),
  website_url: z.string().trim().url(),
  feed_url: z.string().trim().url().optional(),
  api_endpoint: z.string().trim().url().optional(),
  api_key_env: z.string().max(100).optional(),
  parser_type: z.enum(['rss', 'atom', 'json_api', 'html_meta', 'arxiv']).default('rss'),
  enabled: z.boolean().default(true),
  priority: z.number().int().default(5),
  discovery_interval_min: z.number().int().min(1).max(1440).default(60),
  rate_limit_per_hour: z.number().int().positive().default(50),
}).strict()

export const sourceUpdateSchema = sourceCreateSchema.partial().strict()

export const sourceDiscoveryTriggerSchema = z.object({
  max_items: z.coerce.number().int().positive().max(100).default(20),
  force: z.coerce.boolean().default(false),
}).strict()

// ============ 发现去重 ============

export const discoveryListQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(20),
  source_id: z.string().uuid().optional(),
  discovery_status: z.enum(['collected', 'duplicated', 'queued', 'drafted', 'promoted']).optional(),
  q: z.string().trim().max(200).optional(),
  sort: z.enum(['collected_at', 'external_published_at']).default('collected_at'),
}).strict()

export const deduplicateSchema = z.object({
  primary_id: z.string().uuid(),
  reason: z.string().max(500).optional(),
}).strict()

export const promoteToArticleSchema = z.object({
  category_id: z.string().uuid(),
  author_id: z.string().uuid(),
  lang: z.enum(['zh-CN', 'en']),
  use_ai: z.boolean().default(false),
}).strict()

// ============ AI 辅助编辑 ============

export const aiProviderCreateSchema = z.object({
  slug: z.string().trim().min(1).max(50).regex(/^[a-z0-9-_]+$/),
  name: z.string().trim().min(1).max(100),
  provider_type: z.enum(['openai', 'anthropic', 'deepseek', 'qwen', 'claude', 'openrouter', 'other']),
  api_endpoint: z.string().trim().url(),
  api_key_env: z.string().trim().min(1).max(100),
  model_name: z.string().trim().min(1).max(100),
  is_default: z.boolean().default(false),
  enabled: z.boolean().default(true),
  rate_limit_per_min: z.number().int().positive().default(60),
  cost_per_1k_tokens: z.number().nonnegative().default(0),
}).strict()

export const aiProviderUpdateSchema = aiProviderCreateSchema.partial().strict()

export const aiProcessRequestSchema = z.object({
  provider_id: z.string().uuid().optional(),
  processing_type: z.enum([
    'summary', 'classify', 'extract_keywords', 'title_suggest',
    'outline', 'background', 'deep_dive_outline', 'translate',
    'seo_title', 'seo_description', 'fact_check'
  ]),
  target_lang: z.enum(['zh-CN', 'en']).optional(),
  temperature: z.number().min(0).max(2).default(0.3),
  max_tokens: z.coerce.number().int().positive().max(4096).default(800),
}).strict()

export const aiConfirmSchema = z.object({
  confirmed: z.boolean().default(true),
  accepted_text: z.string().max(10000).optional(),
}).strict()

// ============ 编辑审核 ============

export const editorialReviewSchema = z.object({
  review_type: z.enum(['fact_check', 'quality', 'seo', 'final']),
  decision: z.enum(['approve', 'reject', 'needs_revision']),
  comment: z.string().max(2000).optional(),
  auto_advance: z.boolean().default(true),  // 审核通过后自动推进状态
}).strict()

// ============ 广告位 ============

export const adSlotCreateSchema = z.object({
  slot_key: z.string().trim().min(1).max(50).regex(/^[a-z0-9_]+$/),
  slot_name_zh: z.string().trim().min(1).max(200),
  slot_name_en: z.string().trim().min(1).max(200),
  position: z.enum(['header', 'sidebar', 'inline', 'footer', 'between_articles', 'top_banner', 'bottom_banner']),
  page_type: z.enum(['home', 'article', 'list', 'topic', 'author', 'search', 'all']),
  content: z.string().max(10000).optional(),
  is_sponsored: z.boolean().default(false),
  sponsor_name: z.string().max(200).optional(),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().default(0),
  start_at: z.string().datetime().optional(),
  end_at: z.string().datetime().optional(),
}).strict()

export const adSlotUpdateSchema = adSlotCreateSchema.partial().strict()

// ============ 公开 API ============

export const articlePublicQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(12),
  q: z.string().trim().max(200).optional(),
  lang: z.enum(['zh-CN', 'en']).optional(),
  category: z.string().optional(),
  topic: z.string().optional(),
  author: z.string().optional(),
  tag: z.string().optional(),
}).strict()

export const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(200),
  lang: z.enum(['zh-CN', 'en']).optional(),
  category: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(12),
}).strict()

// ============ 类型导出 ============

export type ArticleCreateInput = z.infer<typeof articleCreateSchema>
export type ArticleUpdateInput = z.infer<typeof articleUpdateSchema>
export type ArticleListQuery = z.infer<typeof articleListQuerySchema>
export type ArticleStatusChangeInput = z.infer<typeof articleStatusChangeSchema>
export type SourceCreateInput = z.infer<typeof sourceCreateSchema>
export type SourceUpdateInput = z.infer<typeof sourceUpdateSchema>
export type SourceDiscoveryTriggerInput = z.infer<typeof sourceDiscoveryTriggerSchema>
export type DiscoveryListQuery = z.infer<typeof discoveryListQuerySchema>
export type DeduplicateInput = z.infer<typeof deduplicateSchema>
export type PromoteToArticleInput = z.infer<typeof promoteToArticleSchema>
export type AiProviderCreateInput = z.infer<typeof aiProviderCreateSchema>
export type AiProcessRequestInput = z.infer<typeof aiProcessRequestSchema>
export type EditorialReviewInput = z.infer<typeof editorialReviewSchema>
export type AdSlotCreateInput = z.infer<typeof adSlotCreateSchema>
export type ArticlePublicQuery = z.infer<typeof articlePublicQuerySchema>
export type SearchQuery = z.infer<typeof searchQuerySchema>
