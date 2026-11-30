/**
 * SOLVE ONE — Drizzle ORM Schema
 * 与 migrations/*.sql 严格一一对应。
 * 所有时间为 UTC ISO8601 文本；UUID 为 TEXT。
 * 业务约束（触发器/守卫）定义在 SQL 迁移中，Drizzle 仅映射表结构。
 */

import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  primaryKey,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core'

const utcNow = () => new Date().toISOString()

// ============ users ============
export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    username: text('username').notNull().unique(),
    email: text('email').notNull(),
    emailNormalized: text('email_normalized').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    displayName: text('display_name').notNull(),
    avatarUrl: text('avatar_url'),
    bio: text('bio'),
    role: text('role', { enum: ['user', 'moderator', 'admin'] })
      .notNull()
      .default('user'),
    reputation: integer('reputation').notNull().default(0),
    locale: text('locale').notNull().default('zh-CN'),
    location: text('location'),
    profileVisibility: text('profile_visibility')
      .notNull()
      .default('{"bio":true,"location":true,"contributions":true,"problems":true,"solutions":true}'),
    status: text('status', { enum: ['active', 'suspended'] })
      .notNull()
      .default('active'),
    emailVerifiedAt: text('email_verified_at'),
    lastLoginAt: text('last_login_at'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
    deletedAt: text('deleted_at'),
  },
  (t) => [
    index('idx_users_reputation').on(t.reputation),
    index('idx_users_created').on(t.createdAt),
  ],
)

// ============ sessions ============
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    csrfToken: text('csrf_token').notNull(),
    userAgent: text('user_agent'),
    expiresAt: text('expires_at').notNull(),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    revokedAt: text('revoked_at'),
  },
  (t) => [index('idx_sessions_user').on(t.userId)],
)

// ============ categories / tags ============
export const categories = sqliteTable('categories', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  nameTranslations: text('name_translations').notNull().default('{}'),
  description: text('description'),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: integer('is_active').notNull().default(1),
  createdAt: text('created_at').notNull().$defaultFn(utcNow),
})

export const tags = sqliteTable('tags', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  createdAt: text('created_at').notNull().$defaultFn(utcNow),
})

// ============ problems ============
export const problems = sqliteTable(
  'problems',
  {
    id: text('id').primaryKey(),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
    categoryId: text('category_id').references(() => categories.id),
    title: text('title').notNull(),
    body: text('body').notNull(),
    originalLanguage: text('original_language').notNull().default('zh-CN'),
    imageUrl: text('image_url'),
    status: text('status', {
      enum: ['open', 'in_progress', 'solved', 'unresolved'],
    })
      .notNull()
      .default('open'),
    viewsCount: integer('views_count').notNull().default(0),
    acceptedSolutionId: text('accepted_solution_id').references(
      (): AnySQLiteColumn => solutions.id,
    ),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
    deletedAt: text('deleted_at'),
  },
  (t) => [
    index('idx_problems_author').on(t.authorId),
    index('idx_problems_category').on(t.categoryId),
    index('idx_problems_status').on(t.status, t.createdAt),
    index('idx_problems_created').on(t.createdAt),
  ],
)

export const problemTags = sqliteTable(
  'problem_tags',
  {
    problemId: text('problem_id')
      .notNull()
      .references(() => problems.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [primaryKey({ columns: [t.problemId, t.tagId] })],
)

// ============ translations ============
export const translations = sqliteTable(
  'translations',
  {
    id: text('id').primaryKey(),
    targetType: text('target_type', {
      enum: ['problem', 'solution', 'comment'],
    }).notNull(),
    targetId: text('target_id').notNull(),
    field: text('field', { enum: ['title', 'body'] })
      .notNull()
      .default('body'),
    sourceLocale: text('source_locale').notNull(),
    targetLocale: text('target_locale').notNull(),
    content: text('content').notNull(),
    isMachine: integer('is_machine').notNull().default(1),
    status: text('status', { enum: ['pending', 'completed', 'failed'] })
      .notNull()
      .default('completed'),
    translator: text('translator'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    uniqueIndex('translations_target_unique').on(
      t.targetType,
      t.targetId,
      t.field,
      t.targetLocale,
    ),
  ],
)

// ============ solutions ============
export const solutions = sqliteTable(
  'solutions',
  {
    id: text('id').primaryKey(),
    problemId: text('problem_id')
      .notNull()
      .references(() => problems.id, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
    title: text('title'),
    body: text('body').notNull(),
    steps: text('steps'),
    originalLanguage: text('original_language').notNull().default('zh-CN'),
    status: text('status', {
      enum: ['proposed', 'testing', 'verified', 'failed'],
    })
      .notNull()
      .default('proposed'),
    acceptedAt: text('accepted_at'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
    deletedAt: text('deleted_at'),
  },
  (t) => [
    index('idx_solutions_problem').on(t.problemId, t.createdAt),
    index('idx_solutions_author').on(t.authorId),
    index('idx_solutions_status').on(t.status),
  ],
)

// ============ comments ============
export const comments = sqliteTable(
  'comments',
  {
    id: text('id').primaryKey(),
    problemId: text('problem_id')
      .notNull()
      .references(() => problems.id, { onDelete: 'cascade' }),
    solutionId: text('solution_id').references(() => solutions.id, {
      onDelete: 'cascade',
    }),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
    parentId: text('parent_id').references((): AnySQLiteColumn => comments.id),
    body: text('body').notNull(),
    originalLanguage: text('original_language').notNull().default('zh-CN'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
    deletedAt: text('deleted_at'),
  },
  (t) => [
    index('idx_comments_problem').on(t.problemId, t.createdAt),
    index('idx_comments_author').on(t.authorId),
  ],
)

// ============ votes / bookmarks ============
export const votes = sqliteTable(
  'votes',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetType: text('target_type', {
      enum: ['problem', 'solution', 'comment'],
    }).notNull(),
    targetId: text('target_id').notNull(),
    value: integer('value').notNull().default(1),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    uniqueIndex('votes_user_target_unique').on(
      t.userId,
      t.targetType,
      t.targetId,
    ),
    index('idx_votes_target').on(t.targetType, t.targetId),
  ],
)

export const bookmarks = sqliteTable(
  'bookmarks',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    problemId: text('problem_id')
      .notNull()
      .references(() => problems.id, { onDelete: 'cascade' }),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    uniqueIndex('bookmarks_user_problem_unique').on(t.userId, t.problemId),
  ],
)

// ============ verification_records ============
export const verificationRecords = sqliteTable(
  'verification_records',
  {
    id: text('id').primaryKey(),
    solutionId: text('solution_id')
      .notNull()
      .references(() => solutions.id, { onDelete: 'cascade' }),
    verifierId: text('verifier_id')
      .notNull()
      .references(() => users.id),
    result: text('result', { enum: ['passed', 'failed', 'partial'] }).notNull(),
    notes: text('notes'),
    process: text('process'),
    environment: text('environment'),
    evidenceUrl: text('evidence_url'),
    platformStatus: text('platform_status', {
      enum: ['submitted', 'confirmed', 'rejected'],
    })
      .notNull()
      .default('submitted'),
    reviewedBy: text('reviewed_by').references(() => users.id),
    reviewedAt: text('reviewed_at'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    uniqueIndex('verification_solution_verifier_unique').on(
      t.solutionId,
      t.verifierId,
    ),
  ],
)

// ============ notifications ============
export const notifications = sqliteTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    actorId: text('actor_id').references(() => users.id),
    type: text('type').notNull(),
    targetType: text('target_type'),
    targetId: text('target_id'),
    data: text('data'),
    readAt: text('read_at'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_notifications_user').on(t.userId, t.readAt, t.createdAt)],
)

// ============ reports ============
export const reports = sqliteTable(
  'reports',
  {
    id: text('id').primaryKey(),
    reporterId: text('reporter_id')
      .notNull()
      .references(() => users.id),
    targetType: text('target_type', {
      enum: ['problem', 'solution', 'comment', 'user'],
    }).notNull(),
    targetId: text('target_id').notNull(),
    reason: text('reason').notNull(),
    details: text('details'),
    status: text('status', { enum: ['pending', 'resolved', 'dismissed'] })
      .notNull()
      .default('pending'),
    resolvedBy: text('resolved_by').references(() => users.id),
    resolvedAt: text('resolved_at'),
    resolutionNote: text('resolution_note'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    index('idx_reports_status').on(t.status, t.createdAt),
    index('idx_reports_reporter').on(t.reporterId, t.createdAt),
  ],
)

// ============ reputation_logs ============
export const reputationLogs = sqliteTable(
  'reputation_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    delta: integer('delta').notNull(),
    reason: text('reason').notNull(),
    actorId: text('actor_id').references(() => users.id),
    targetType: text('target_type'),
    targetId: text('target_id'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_reputation_logs_user').on(t.userId, t.createdAt)],
)

// ============ user_settings ============
export const userSettings = sqliteTable('user_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull().default('zh-CN'),
  theme: text('theme', { enum: ['light', 'dark', 'system'] })
    .notNull()
    .default('system'),
  emailNotifications: integer('email_notifications').notNull().default(1),
  pushNotifications: integer('push_notifications').notNull().default(1),
  preferences: text('preferences').notNull().default('{}'),
  updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
})

// ============ audit_logs ============
export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    actorId: text('actor_id'),
    action: text('action').notNull(),
    targetType: text('target_type'),
    targetId: text('target_id'),
    detail: text('detail'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_audit_logs_actor').on(t.actorId, t.createdAt)],
)

// ============ auth token / rate limit ============
export const emailVerificationTokens = sqliteTable(
  'email_verification_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: text('expires_at').notNull(),
    usedAt: text('used_at'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_email_verification_user').on(t.userId, t.createdAt)],
)

export const passwordResetTokens = sqliteTable(
  'password_reset_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: text('expires_at').notNull(),
    usedAt: text('used_at'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_password_reset_user').on(t.userId, t.createdAt)],
)

export const authRateLimits = sqliteTable('auth_rate_limits', {
  keyHash: text('key_hash').primaryKey(),
  windowStart: integer('window_start').notNull(),
  count: integer('count').notNull(),
  updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
})

// ============ 阶段六：用户中心 ============
export const solutionBookmarks = sqliteTable(
  'solution_bookmarks',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    solutionId: text('solution_id')
      .notNull()
      .references(() => solutions.id, { onDelete: 'cascade' }),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    uniqueIndex('solution_bookmarks_user_solution_unique').on(t.userId, t.solutionId),
    index('idx_solution_bookmarks_user').on(t.userId, t.createdAt),
  ],
)

export const accountDeletionRequests = sqliteTable(
  'account_deletion_requests',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: text('reason'),
    status: text('status', { enum: ['pending', 'cancelled', 'completed'] })
      .notNull()
      .default('pending'),
    note: text('note'),
    processedBy: text('processed_by').references(() => users.id),
    processedAt: text('processed_at'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_deletion_requests_status').on(t.status, t.createdAt)],
)

// ============ 阶段六：贡献事件 ============
export const contributionEvents = sqliteTable(
  'contribution_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    points: integer('points').notNull().default(0),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    uniqueIndex('contribution_events_unique').on(
      t.userId,
      t.eventType,
      t.targetType,
      t.targetId,
    ),
    index('idx_contribution_events_user').on(t.userId, t.createdAt),
    index('idx_contribution_events_type').on(t.eventType, t.createdAt),
  ],
)

// ============ 阶段九：上传元数据 ============
export const uploads = sqliteTable(
  'uploads',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', {
      enum: ['avatar', 'problem_image', 'solution_evidence'],
    }).notNull(),
    objectKey: text('object_key').notNull().unique(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    originalName: text('original_name'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    deletedAt: text('deleted_at'),
  },
  (t) => [
    index('idx_uploads_owner').on(t.ownerId, t.createdAt),
    index('idx_uploads_kind').on(t.kind, t.createdAt),
  ],
)

// ============ 阶段八：AI 调用审计 ============
export const aiUsageLogs = sqliteTable(
  'ai_usage_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    feature: text('feature').notNull(),
    model: text('model'),
    status: text('status', { enum: ['success', 'error', 'blocked'] }).notNull(),
    tokensInput: integer('tokens_input').notNull().default(0),
    tokensOutput: integer('tokens_output').notNull().default(0),
    errorCode: text('error_code'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    index('idx_ai_usage_user').on(t.userId, t.createdAt),
    index('idx_ai_usage_feature').on(t.feature, t.createdAt),
  ],
)

// ============ 类型导出 ============
export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type Problem = typeof problems.$inferSelect
export type NewProblem = typeof problems.$inferInsert
export type Solution = typeof solutions.$inferSelect
export type NewSolution = typeof solutions.$inferInsert
export type Comment = typeof comments.$inferSelect
export type Session = typeof sessions.$inferSelect
export type VerificationRecord = typeof verificationRecords.$inferSelect
