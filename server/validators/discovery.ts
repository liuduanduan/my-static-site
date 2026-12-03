/**
 * SOLVE ONE — Discovery Validators (Migration 0017)
 */

import { z } from 'zod'

// ============ 来源管理 ============

export const discoverySourceCreateSchema = z.object({
  source_name: z.string().trim().min(1).max(100),
  source_type: z.enum(['stack_exchange', 'zhihu', 'github_issues', 'reddit', 'other']),
  website_url: z.string().trim().url(),
  api_endpoint: z.string().trim().url().optional(),
  permission_status: z.enum(['allowed', 'restricted', 'prohibited']).default('prohibited'),
  commercial_use_allowed: z.boolean().default(false),
  api_terms_url: z.string().trim().url().optional(),
  content_license_policy: z.string().trim().max(2000).optional(),
  config: z.record(z.unknown()).default({}),
  enabled: z.boolean().default(false),
}).strict()

export const discoverySourceUpdateSchema = discoverySourceCreateSchema.partial().strict().refine(
  (input) => Object.values(input).some((v) => v !== undefined),
  { message: 'At least one field is required' },
)

// ============ 触发发现 ============

export const discoveryTriggerSchema = z.object({
  q: z.string().trim().max(200).optional(),
  tags: z.array(z.string().trim().max(60)).max(10).optional(),
  site: z.string().trim().max(60).optional(), // Stack Exchange site (e.g. stackoverflow)
  from_date: z.string().trim().max(40).optional(),
  to_date: z.string().trim().max(40).optional(),
  min_score: z.coerce.number().int().min(0).max(1_000_000).optional(),
  min_answers: z.coerce.number().int().min(0).max(10_000).optional(),
  accepted_only: z.boolean().default(false),
  sort: z.enum(['votes', 'activity', 'creation']).default('votes'),
  max_items: z.coerce.number().int().min(1).max(100).default(50),
}).strict()

// ============ 发现查询（列表） ============

export const discoveryImportQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  source_id: z.string().uuid().optional(),
  review_status: z.enum(['pending', 'approved', 'rejected', 'dismissed']).optional(),
  import_mode: z.enum(['link_only', 'full', 'translated']).optional(),
  q: z.string().trim().max(100).optional(),
}).strict()

export const discoveryIngestionQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  source_id: z.string().uuid().optional(),
  status: z.enum(['completed', 'partial', 'failed']).optional(),
}).strict()

// ============ 审核 ============

export const discoveryReviewSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  import_mode: z.enum(['link_only', 'full', 'translated']).optional(), // approve 时必填
  reason: z.string().trim().max(500).optional(), // reject / dismissed 时可选
  noindex: z.boolean().optional(), // full 导入时控制 robots
}).strict().refine(
  (v) => v.decision !== 'approve' || v.import_mode,
  { message: 'import_mode is required when approving' },
)

// ============ 下架 ============

export const discoveryDismissSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
}).strict()

// ============ 手工录入（知乎 / GitHub Issues / 通用） ============

export const discoveryManualEntrySchema = z.object({
  source_type: z.enum(['zhihu', 'github_issues', 'other']),
  source_name: z.string().trim().max(100).optional(), // 可选：如果 source 未预先创建则新建
  source_url: z.string().trim().url(),
  source_post_id: z.string().trim().max(100),
  title: z.string().trim().min(1).max(500),
  summary: z.string().trim().max(2000).optional(),
  source_author: z.string().trim().max(200).optional(),
  source_author_url: z.string().trim().url().optional(),
  content_license: z.string().trim().max(100).optional(),
  license_url: z.string().trim().url().optional(),
  original_created_at: z.string().trim().max(40).optional(),
  permission_status: z.enum(['link_only', 'pending_review']).default('pending_review'),
  import_mode: z.enum(['link_only', 'full']).default('link_only'),
  commercial_use_allowed: z.boolean().default(false),
}).strict()

// ============ 类型导出 ============

export type DiscoverySourceCreateInput = z.infer<typeof discoverySourceCreateSchema>
export type DiscoverySourceUpdateInput = z.infer<typeof discoverySourceUpdateSchema>
export type DiscoveryTriggerInput = z.infer<typeof discoveryTriggerSchema>
export type DiscoveryImportQuery = z.infer<typeof discoveryImportQuerySchema>
export type DiscoveryIngestionQuery = z.infer<typeof discoveryIngestionQuerySchema>
export type DiscoveryReviewInput = z.infer<typeof discoveryReviewSchema>
export type DiscoveryDismissInput = z.infer<typeof discoveryDismissSchema>
export type DiscoveryManualEntryInput = z.infer<typeof discoveryManualEntrySchema>
