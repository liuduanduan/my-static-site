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
  real,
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
    // discovery 增量字段（Migration 0017）
    sourceId: text('source_id'),
    importId: text('import_id'),
    sourcePostId: text('source_post_id'),
    originalUrl: text('original_url'),
    originalAuthor: text('original_author'),
    originalCreatedAt: text('original_created_at'),
    sourcePermission: text('source_permission').default('link_only'),
    sourceScore: integer('source_score'),
    sourceScoreUpdatedAt: text('source_score_updated_at'),
    sourceLicense: text('source_license'),
    sourceAttribution: text('source_attribution'),
    isImported: integer('is_imported').notNull().default(0),
    noindex: integer('noindex').notNull().default(0),
  },
  (t) => [
    index('idx_problems_author').on(t.authorId),
    index('idx_problems_category').on(t.categoryId),
    index('idx_problems_status').on(t.status, t.createdAt),
    index('idx_problems_created').on(t.createdAt),
    index('idx_problems_imported').on(t.isImported, t.createdAt),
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
    // discovery 增量字段（Migration 0017）
    sourceAnswerId: text('source_answer_id'),
    discoveryImportId: text('discovery_import_id'),
    isImported: integer('is_imported').notNull().default(0),
    sourceScore: integer('source_score'),
    sourceScoreUpdatedAt: text('source_score_updated_at'),
    sourceLicense: text('source_license'),
    sourceAttribution: text('source_attribution'),
  },
  (t) => [
    index('idx_solutions_problem').on(t.problemId, t.createdAt),
    index('idx_solutions_author').on(t.authorId),
    index('idx_solutions_status').on(t.status),
    index('idx_solutions_imported').on(t.isImported),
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

// ============ Global Discovery：来源平台（Migration 0017） ============
export const discoverySources = sqliteTable(
  'discovery_sources',
  {
    id: text('id').primaryKey(),
    sourceName: text('source_name').notNull(),
    sourceType: text('source_type', {
      enum: ['stack_exchange', 'zhihu', 'github_issues', 'reddit', 'other'],
    }).notNull(),
    websiteUrl: text('website_url').notNull(),
    apiEndpoint: text('api_endpoint'),
    permissionStatus: text('permission_status', {
      enum: ['allowed', 'restricted', 'prohibited'],
    }).notNull().default('prohibited'),
    commercialUseAllowed: integer('commercial_use_allowed').notNull().default(0),
    apiTermsUrl: text('api_terms_url'),
    contentLicensePolicy: text('content_license_policy'),
    enabled: integer('enabled').notNull().default(0),
    config: text('config').notNull().default('{}'),
    lastCheckedAt: text('last_checked_at'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    index('idx_discovery_sources_type').on(t.sourceType),
    index('idx_discovery_sources_enabled').on(t.enabled),
  ],
)

// ============ Global Discovery：导入记录（含许可快照） ============
export const discoveryImports = sqliteTable(
  'discovery_imports',
  {
    id: text('id').primaryKey(),
    sourceId: text('source_id').notNull().references(() => discoverySources.id, { onDelete: 'cascade' }),
    sourcePostId: text('source_post_id').notNull(),
    sourceUrl: text('source_url').notNull(),
    sourceAuthor: text('source_author'),
    sourceAuthorUrl: text('source_author_url'),
    sourceTitle: text('source_title'),
    sourceBody: text('source_body'),
    originalCreatedAt: text('original_created_at'),
    sourceScore: integer('source_score'),
    sourceAnswerCount: integer('source_answer_count'),
    sourceViewCount: integer('source_view_count'),
    sourceScoreUpdatedAt: text('source_score_updated_at'),
    collectedAt: text('collected_at').notNull().$defaultFn(utcNow),
    permissionStatus: text('permission_status', {
      enum: ['approved_open_license', 'explicit_permission', 'link_only', 'pending_review', 'prohibited'],
    }).notNull().default('pending_review'),
    contentLicense: text('content_license'),
    licenseVersion: text('license_version'),
    licenseUrl: text('license_url'),
    attributionText: text('attribution_text'),
    commercialUseAllowed: integer('commercial_use_allowed').notNull().default(0),
    importMode: text('import_mode', {
      enum: ['link_only', 'full', 'translated'],
    }).notNull().default('link_only'),
    reviewStatus: text('review_status', {
      enum: ['pending', 'approved', 'rejected', 'dismissed'],
    }).notNull().default('pending'),
    reviewedBy: text('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: text('reviewed_at'),
    dismissalReason: text('dismissal_reason'),
    dismissedAt: text('dismissed_at'),
    duplicateOf: text('duplicate_of'),
    problemId: text('problem_id').references(() => problems.id, { onDelete: 'set null' }),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    index('idx_discovery_imports_source').on(t.sourceId),
    index('idx_discovery_imports_review').on(t.reviewStatus, t.collectedAt),
    index('idx_discovery_imports_problem').on(t.problemId),
    index('idx_discovery_imports_url').on(t.sourceUrl),
    uniqueIndex('discovery_imports_source_post_unique').on(t.sourceId, t.sourcePostId),
  ],
)

// ============ Global Discovery：采集历史 ============
export const discoveryIngestion = sqliteTable(
  'discovery_ingestion',
  {
    id: text('id').primaryKey(),
    sourceId: text('source_id').notNull().references(() => discoverySources.id, { onDelete: 'cascade' }),
    triggeredBy: text('triggered_by').references(() => users.id, { onDelete: 'set null' }),
    triggeredAt: text('triggered_at').notNull().$defaultFn(utcNow),
    paramsJson: text('params_json').notNull().default('{}'),
    apiEndpoint: text('api_endpoint'),
    apiVersion: text('api_version'),
    itemsTotal: integer('items_total'),
    itemsCollected: integer('items_collected'),
    itemsRejected: integer('items_rejected'),
    durationMs: integer('duration_ms'),
    status: text('status', { enum: ['completed', 'partial', 'failed'] }).notNull().default('completed'),
    errorMessage: text('error_message'),
    cursorPosition: text('cursor_position'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    index('idx_discovery_ingestion_source').on(t.sourceId, t.triggeredAt),
    index('idx_discovery_ingestion_status').on(t.status),
  ],
)

// ============ Global Discovery：外部方案（回答） ============
export const discoverySolutions = sqliteTable(
  'discovery_solutions',
  {
    id: text('id').primaryKey(),
    importId: text('import_id').notNull().references(() => discoveryImports.id, { onDelete: 'cascade' }),
    sourceAnswerId: text('source_answer_id').notNull(),
    sourceAuthor: text('source_author'),
    sourceAuthorUrl: text('source_author_url'),
    sourceBody: text('source_body').notNull(),
    sourceScore: integer('source_score'),
    originalCreatedAt: text('original_created_at'),
    accepted: integer('accepted').notNull().default(0),
    solutionId: text('solution_id').references(() => solutions.id, { onDelete: 'set null' }),
    importMode: text('import_mode', { enum: ['link_only', 'full'] }).notNull().default('link_only'),
    permissionStatus: text('permission_status').notNull().default('pending_review'),
    reviewStatus: text('review_status').notNull().default('pending'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    index('idx_discovery_solutions_import').on(t.importId),
    index('idx_discovery_solutions_solution').on(t.solutionId),
    uniqueIndex('discovery_solutions_import_answer_unique').on(t.importId, t.sourceAnswerId),
  ],
)

// ============ Discovery 1.0 — 内容主表 + 关联 8 张表（Migration 0018） ============

// --- 内容主表：四类内容分离 ---
export const discoveryContents = sqliteTable(
  'discovery_contents',
  {
    id: text('id').primaryKey(),
    contentType: text('content_type', {
      enum: ['raw_external', 'imported_external', 'solvedited', 'solveoriginal'],
    }).notNull(),
    discoverySourceId: text('discovery_source_id').references(() => discoverySources.id, { onDelete: 'set null' }),
    sourceImportId: text('source_import_id').references(() => discoveryImports.id, { onDelete: 'set null' }),
    problemId: text('problem_id').references(() => problems.id, { onDelete: 'set null' }),
    sourcePostId: text('source_post_id'),
    sourceUrl: text('source_url'),
    sourceAuthor: text('source_author'),
    sourceAuthorUrl: text('source_author_url'),
    title: text('title').notNull(),
    body: text('body'),
    editedBody: text('edited_body'),
    originalBody: text('original_body'),
    language: text('language').notNull().default('en'),
    translatedTitle: text('translated_title'),
    translatedBody: text('translated_body'),
    translationAi: integer('translation_ai').notNull().default(0),
    permissionStatus: text('permission_status', {
      enum: ['approved_open_license', 'explicit_permission', 'link_only', 'pending_review', 'prohibited'],
    }).notNull().default('pending_review'),
    contentLicense: text('content_license'),
    licenseVersion: text('license_version'),
    licenseUrl: text('license_url'),
    attributionText: text('attribution_text'),
    commercialUseAllowed: integer('commercial_use_allowed').notNull().default(0),
    importAllowed: integer('import_allowed').notNull().default(0),
    translateAllowed: integer('translate_allowed').notNull().default(0),
    adaptAllowed: integer('adapt_allowed').notNull().default(0),
    contentStatus: text('content_status', {
      enum: ['discovered', 'classified', 'deduplicated', 'permission_pending',
             'approved', 'link_only', 'rejected', 'edited', 'reviewed',
             'published', 'updated', 'hidden', 'takedown'],
    }).notNull().default('discovered'),
    publishedAt: text('published_at'),
    hiddenAt: text('hidden_at'),
    takenDownAt: text('taken_down_at'),
    takedownReason: text('takedown_reason'),
    sourceScore: integer('source_score'),
    sourceAnswerCount: integer('source_answer_count'),
    sourceViewCount: integer('source_view_count'),
    sourceScoreUpdatedAt: text('source_score_updated_at'),
    categorySlug: text('category_slug'),
    tags: text('tags').notNull().default('[]'),
    isFeatured: integer('is_featured').notNull().default(0),
    slug: text('slug').notNull(),
    metaDescription: text('meta_description'),
    noindex: integer('noindex').notNull().default(0),
    viewCount: integer('view_count').notNull().default(0),
    bookmarkCount: integer('bookmark_count').notNull().default(0),
    serviceRequestCount: integer('service_request_count').notNull().default(0),
    collectedAt: text('collected_at').notNull(),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
    deletedAt: text('deleted_at'),
  },
  (t) => [
    uniqueIndex('discovery_contents_slug_unique').on(t.slug),
    index('idx_discovery_contents_status').on(t.contentStatus, t.updatedAt),
    index('idx_discovery_contents_permission').on(t.permissionStatus),
    index('idx_discovery_contents_source').on(t.discoverySourceId),
    index('idx_discovery_contents_category').on(t.categorySlug),
    index('idx_discovery_contents_type').on(t.contentType),
    index('idx_discovery_contents_import').on(t.sourceImportId),
  ],
)

// --- discovery_licenses ---
export const discoveryLicenses = sqliteTable(
  'discovery_licenses',
  {
    id: text('id').primaryKey(),
    contentId: text('content_id').notNull().references(() => discoveryContents.id, { onDelete: 'cascade' }),
    proofType: text('proof_type', {
      enum: ['api_return', 'url_screenshot', 'email_confirmation', 'contract_attachment', 'manual_declaration', 'other'],
    }).notNull(),
    proofUrl: text('proof_url'),
    proofText: text('proof_text'),
    verifiedBy: text('verified_by').references(() => users.id, { onDelete: 'set null' }),
    verifiedAt: text('verified_at'),
    expiresAt: text('expires_at'),
    notes: text('notes'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_discovery_licenses_content').on(t.contentId)],
)

// --- discovery_translations ---
export const discoveryTranslations = sqliteTable(
  'discovery_translations',
  {
    id: text('id').primaryKey(),
    contentId: text('content_id').notNull().references(() => discoveryContents.id, { onDelete: 'cascade' }),
    languageCode: text('language_code').notNull(),
    title: text('title'),
    body: text('body'),
    isAi: integer('is_ai').notNull().default(0),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    index('idx_discovery_translations_content').on(t.contentId, t.languageCode),
    uniqueIndex('discovery_translations_content_lang_unique').on(t.contentId, t.languageCode),
  ],
)

// --- discovery_versions ---
export const discoveryVersions = sqliteTable(
  'discovery_versions',
  {
    id: text('id').primaryKey(),
    contentId: text('content_id').notNull().references(() => discoveryContents.id, { onDelete: 'cascade' }),
    versionNo: integer('version_no').notNull(),
    editedBody: text('edited_body'),
    editedTitle: text('edited_title'),
    diffSummary: text('diff_summary'),
    changeType: text('change_type', {
      enum: ['edit', 'publish', 'hide', 'takedown', 'restore'],
    }).notNull().default('edit'),
    editedBy: text('edited_by').references(() => users.id, { onDelete: 'set null' }),
    editedAt: text('edited_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    index('idx_discovery_versions_content').on(t.contentId, t.versionNo),
    uniqueIndex('discovery_versions_content_vno_unique').on(t.contentId, t.versionNo),
  ],
)

// --- discovery_reviews ---
export const discoveryReviews = sqliteTable(
  'discovery_reviews',
  {
    id: text('id').primaryKey(),
    contentId: text('content_id').notNull().references(() => discoveryContents.id, { onDelete: 'cascade' }),
    reviewType: text('review_type', { enum: ['permission', 'content_quality', 'final'] }).notNull(),
    decision: text('decision', { enum: ['approve', 'reject', 'needs_revision', 'link_only'] }).notNull(),
    reviewerId: text('reviewer_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
    reviewedAt: text('reviewed_at').notNull().$defaultFn(utcNow),
    comment: text('comment'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_discovery_reviews_content').on(t.contentId, t.reviewedAt)],
)

// --- discovery_publish_logs ---
export const discoveryPublishLogs = sqliteTable(
  'discovery_publish_logs',
  {
    id: text('id').primaryKey(),
    contentId: text('content_id').notNull().references(() => discoveryContents.id, { onDelete: 'cascade' }),
    action: text('action', { enum: ['publish', 'hide', 'takedown', 'restore', 'update'] }).notNull(),
    actorId: text('actor_id').references(() => users.id, { onDelete: 'set null' }),
    note: text('note'),
    actedAt: text('acted_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_discovery_publish_logs_content').on(t.contentId, t.actedAt)],
)

// --- discovery_complaints ---
export const discoveryComplaints = sqliteTable(
  'discovery_complaints',
  {
    id: text('id').primaryKey(),
    contentId: text('content_id').notNull().references(() => discoveryContents.id, { onDelete: 'cascade' }),
    reporterId: text('reporter_id').references(() => users.id, { onDelete: 'set null' }),
    complaintType: text('complaint_type', {
      enum: ['copyright', 'inaccurate', 'outdated', 'spam', 'harassment', 'other'],
    }).notNull(),
    reason: text('reason').notNull(),
    status: text('status', { enum: ['open', 'investigating', 'resolved', 'rejected', 'closed'] }).notNull().default('open'),
    handlingAction: text('handling_action'),
    handledBy: text('handled_by').references(() => users.id, { onDelete: 'set null' }),
    handledAt: text('handled_at'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    index('idx_discovery_complaints_status').on(t.status, t.createdAt),
    index('idx_discovery_complaints_content').on(t.contentId),
  ],
)

// --- discovery_service_requests ---
export const discoveryServiceRequests = sqliteTable(
  'discovery_service_requests',
  {
    id: text('id').primaryKey(),
    contentId: text('content_id').notNull().references(() => discoveryContents.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    serviceType: text('service_type', { enum: ['diagnosis', 'implementation', 'consultation', 'other'] }).notNull(),
    description: text('description').notNull(),
    contact: text('contact'),
    status: text('status', { enum: ['new', 'contacted', 'in_progress', 'completed', 'cancelled'] }).notNull().default('new'),
    handlerId: text('handler_id').references(() => users.id, { onDelete: 'set null' }),
    handledAt: text('handled_at'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    index('idx_discovery_service_requests_content').on(t.contentId),
    index('idx_discovery_service_requests_status').on(t.status, t.createdAt),
  ],
)

// --- discovery_status_logs（统一审计） ---
export const discoveryStatusLogs = sqliteTable(
  'discovery_status_logs',
  {
    id: text('id').primaryKey(),
    contentId: text('content_id').notNull().references(() => discoveryContents.id, { onDelete: 'cascade' }),
    fromStatus: text('from_status'),
    toStatus: text('to_status').notNull(),
    actorId: text('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    detailJson: text('detail_json'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    index('idx_discovery_status_logs_content').on(t.contentId, t.createdAt),
    index('idx_discovery_status_logs_action').on(t.action),
  ],
)

// ============ AI INSIGHT 1.0（Migration 0019） ============

// --- insight_categories ---
export const insightCategories = sqliteTable(
  'insight_categories',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    nameZh: text('name_zh').notNull(),
    nameEn: text('name_en').notNull(),
    descriptionZh: text('description_zh'),
    descriptionEn: text('description_en'),
    sortOrder: integer('sort_order').notNull().default(0),
    icon: text('icon'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_insight_categories_sort').on(t.sortOrder)],
)

// --- insight_tags ---
export const insightTags = sqliteTable(
  'insight_tags',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    nameZh: text('name_zh').notNull(),
    nameEn: text('name_en').notNull(),
    usageCount: integer('usage_count').notNull().default(0),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_insight_tags_slug').on(t.slug)],
)

// --- insight_authors ---
export const insightAuthors = sqliteTable(
  'insight_authors',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    slug: text('slug').notNull().unique(),
    displayNameZh: text('display_name_zh').notNull(),
    displayNameEn: text('display_name_en').notNull(),
    bioZh: text('bio_zh'),
    bioEn: text('bio_en'),
    avatarUrl: text('avatar_url'),
    role: text('role').notNull().default('editor'),
    twitterUrl: text('twitter_url'),
    githubUrl: text('github_url'),
    linkedinUrl: text('linkedin_url'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
    deletedAt: text('deleted_at'),
  },
  (t) => [index('idx_insight_authors_slug').on(t.slug)],
)

// --- insight_topics ---
export const insightTopics = sqliteTable(
  'insight_topics',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    titleZh: text('title_zh').notNull(),
    titleEn: text('title_en').notNull(),
    summaryZh: text('summary_zh'),
    summaryEn: text('summary_en'),
    coverImage: text('cover_image'),
    status: text('status').notNull().default('active'),
    startDate: text('start_date'),
    endDate: text('end_date'),
    isFeatured: integer('is_featured').notNull().default(0),
    articleCount: integer('article_count').notNull().default(0),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_insight_topics_status').on(t.status, t.isFeatured, t.startDate)],
)

// --- insight_articles — 核心表 ---
export const insightArticles = sqliteTable(
  'insight_articles',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    lang: text('lang', { enum: ['zh-CN', 'en'] as const }).notNull(),
    categoryId: text('category_id').notNull().references(() => insightCategories.id),
    authorId: text('author_id').notNull().references(() => insightAuthors.id),
    title: text('title').notNull(),
    summary: text('summary').notNull(),
    bodyMarkdown: text('body_markdown').notNull(),
    bodyHtml: text('body_html'),
    canonicalId: text('canonical_id').notNull(),
    coverImage: text('cover_image'),
    coverCaption: text('cover_caption'),
    articleStatus: text('article_status', {
      enum: ['drafted', 'fact_check', 'reviewed', 'published', 'updated', 'withdrawn'] as const,
    }).notNull().default('drafted'),
    isFeatured: integer('is_featured').notNull().default(0),
    isBreaking: integer('is_breaking').notNull().default(0),
    readingTimeMin: integer('reading_time_min'),
    wordCount: integer('word_count'),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    canonicalUrl: text('canonical_url'),
    noindex: integer('noindex').notNull().default(0),
    viewCount: integer('view_count').notNull().default(0),
    bookmarkCount: integer('bookmark_count').notNull().default(0),
    shareCount: integer('share_count').notNull().default(0),
    primarySource: text('primary_source'),
    secondarySources: text('secondary_sources'),
    topicId: text('topic_id').references(() => insightTopics.id, { onDelete: 'set null' }),
    publishedAt: text('published_at'),
    scheduledAt: text('scheduled_at'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
    deletedAt: text('deleted_at'),
  },
  (t) => [
    uniqueIndex('insight_articles_lang_slug_unique').on(t.lang, t.slug),
    index('idx_articles_category_status').on(t.categoryId, t.articleStatus, t.publishedAt),
    index('idx_articles_lang_status').on(t.lang, t.articleStatus, t.publishedAt),
    index('idx_articles_featured').on(t.lang, t.articleStatus, t.isFeatured, t.publishedAt),
    index('idx_articles_canonical').on(t.canonicalId),
    index('idx_articles_topic').on(t.topicId, t.articleStatus),
  ],
)

// --- insight_article_tags ---
export const insightArticleTags = sqliteTable(
  'insight_article_tags',
  {
    articleId: text('article_id')
      .notNull()
      .references(() => insightArticles.id, { onDelete: 'cascade' }),
    tagId: text('tag_id')
      .notNull()
      .references(() => insightTags.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.articleId, t.tagId] }),
    index('idx_article_tags_tag').on(t.tagId),
  ],
)

// --- insight_topic_articles ---
export const insightTopicArticles = sqliteTable(
  'insight_topic_articles',
  {
    topicId: text('topic_id')
      .notNull()
      .references(() => insightTopics.id, { onDelete: 'cascade' }),
    articleId: text('article_id')
      .notNull()
      .references(() => insightArticles.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.topicId, t.articleId] })],
)

// --- insight_article_revisions ---
export const insightArticleRevisions = sqliteTable(
  'insight_article_revisions',
  {
    id: text('id').primaryKey(),
    articleId: text('article_id')
      .notNull()
      .references(() => insightArticles.id, { onDelete: 'cascade' }),
    versionNo: integer('version_no').notNull(),
    title: text('title'),
    summary: text('summary'),
    bodyMarkdown: text('body_markdown'),
    diffSummary: text('diff_summary'),
    changeType: text('change_type').notNull(),
    editedBy: text('edited_by').references(() => users.id, { onDelete: 'set null' }),
    editedAt: text('edited_at').notNull(),
  },
  (t) => [
    index('idx_revisions_article').on(t.articleId, t.versionNo),
    uniqueIndex('insight_article_revisions_article_vno_unique').on(t.articleId, t.versionNo),
  ],
)

// --- insight_editorial_reviews ---
export const insightEditorialReviews = sqliteTable(
  'insight_editorial_reviews',
  {
    id: text('id').primaryKey(),
    articleId: text('article_id')
      .notNull()
      .references(() => insightArticles.id, { onDelete: 'cascade' }),
    reviewType: text('review_type').notNull(),
    decision: text('decision').notNull(),
    reviewerId: text('reviewer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    comment: text('comment'),
    reviewedAt: text('reviewed_at').notNull(),
  },
  (t) => [index('idx_reviews_article').on(t.articleId, t.reviewedAt)],
)

// --- insight_sources ---
export const insightSources = sqliteTable(
  'insight_sources',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    nameZh: text('name_zh'),
    sourceType: text('source_type', {
      enum: ['rss', 'api', 'blog', 'official_news', 'arxiv'] as const,
    }).notNull(),
    websiteUrl: text('website_url').notNull(),
    feedUrl: text('feed_url'),
    apiEndpoint: text('api_endpoint'),
    apiKeyEnv: text('api_key_env'),
    parserType: text('parser_type', {
      enum: ['rss', 'atom', 'json_api', 'html_meta', 'arxiv'] as const,
    }).notNull().default('rss'),
    enabled: integer('enabled').notNull().default(1),
    priority: integer('priority').notNull().default(5),
    discoveryIntervalMin: integer('discovery_interval_min').notNull().default(60),
    rateLimitPerHour: integer('rate_limit_per_hour').notNull().default(50),
    lastDiscoveredAt: text('last_discovered_at'),
    lastStatus: text('last_status'),
    lastError: text('last_error'),
    totalItems: integer('total_items').notNull().default(0),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_sources_enabled').on(t.enabled, t.sourceType)],
)

// --- insight_discovery_items ---
export const insightDiscoveryItems = sqliteTable(
  'insight_discovery_items',
  {
    id: text('id').primaryKey(),
    sourceId: text('source_id').notNull().references(() => insightSources.id),
    externalId: text('external_id'),
    externalUrl: text('external_url').notNull(),
    externalTitle: text('external_title'),
    externalSummary: text('external_summary'),
    externalAuthor: text('external_author'),
    externalPublishedAt: text('external_published_at'),
    collectedAt: text('collected_at').notNull(),
    hash: text('hash').notNull(),
    discoveryStatus: text('discovery_status', {
      enum: ['collected', 'duplicated', 'queued', 'drafted', 'promoted'] as const,
    }).notNull().default('collected'),
    promotedArticleId: text('promoted_article_id').references(() => insightArticles.id, { onDelete: 'set null' }),
    deduplicatedBy: text('deduplicated_by'),
    fetchStatus: text('fetch_status'),
    fetchError: text('fetch_error'),
    retryCount: integer('retry_count').notNull().default(0),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
  },
  (t) => [
    index('idx_discovery_source_status').on(t.sourceId, t.discoveryStatus),
    index('idx_discovery_hash').on(t.hash),
    index('idx_discovery_url').on(t.externalUrl),
  ],
)

// --- insight_ai_providers ---
export const insightAiProviders = sqliteTable(
  'insight_ai_providers',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    providerType: text('provider_type', {
      enum: ['openai', 'anthropic', 'deepseek', 'qwen', 'claude', 'openrouter', 'other'] as const,
    }).notNull(),
    apiEndpoint: text('api_endpoint').notNull(),
    apiKeyEnv: text('api_key_env').notNull(),
    modelName: text('model_name').notNull(),
    isDefault: integer('is_default').notNull().default(0),
    enabled: integer('enabled').notNull().default(1),
    rateLimitPerMin: integer('rate_limit_per_min').notNull().default(60),
    costPer1kTokens: real('cost_per_1k_tokens').notNull().default(0.0),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_insight_ai_providers_slug').on(t.slug)],
)

// --- insight_ai_processings ---
export const insightAiProcessings = sqliteTable(
  'insight_ai_processings',
  {
    id: text('id').primaryKey(),
    articleId: text('article_id')
      .notNull()
      .references(() => insightArticles.id, { onDelete: 'cascade' }),
    providerId: text('provider_id').notNull().references(() => insightAiProviders.id),
    processingType: text('processing_type').notNull(),
    inputText: text('input_text'),
    outputText: text('output_text'),
    modelName: text('model_name'),
    tokensUsed: integer('tokens_used'),
    costUsed: real('cost_used'),
    userConfirmed: integer('user_confirmed').notNull().default(0),
    replacedBy: integer('replaced_by').notNull().default(0),
    createdBy: text('created_by').references(() => users.id),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_ai_processings_article').on(t.articleId, t.createdAt)],
)

// --- insight_ad_slots ---
export const insightAdSlots = sqliteTable(
  'insight_ad_slots',
  {
    id: text('id').primaryKey(),
    slotKey: text('slot_key').notNull().unique(),
    slotNameZh: text('slot_name_zh').notNull(),
    slotNameEn: text('slot_name_en').notNull(),
    position: text('position', {
      enum: ['header', 'sidebar', 'inline', 'footer', 'between_articles', 'top_banner', 'bottom_banner'] as const,
    }).notNull(),
    pageType: text('page_type', {
      enum: ['home', 'article', 'list', 'topic', 'author', 'search', 'all'] as const,
    }).notNull(),
    content: text('content'),
    isSponsored: integer('is_sponsored').notNull().default(0),
    sponsorName: text('sponsor_name'),
    isActive: integer('is_active').notNull().default(1),
    sortOrder: integer('sort_order').notNull().default(0),
    startAt: text('start_at'),
    endAt: text('end_at'),
    createdAt: text('created_at').notNull().$defaultFn(utcNow),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
  },
  (t) => [index('idx_ad_slots_active').on(t.isActive, t.position)],
)

// --- insight_site_config ---
export const insightSiteConfig = sqliteTable(
  'insight_site_config',
  {
    configKey: text('config_key').primaryKey(),
    configValue: text('config_value').notNull(),
    configType: text('config_type').notNull().default('string'),
    updatedBy: text('updated_by').references(() => users.id),
    updatedAt: text('updated_at').notNull().$defaultFn(utcNow),
  },
)

// --- insight_analytics_daily ---
export const insightAnalyticsDaily = sqliteTable(
  'insight_analytics_daily',
  {
    statDate: text('stat_date').notNull(),
    articleId: text('article_id').references(() => insightArticles.id, { onDelete: 'set null' }),
    categoryId: text('category_id').references(() => insightCategories.id),
    topicId: text('topic_id').references(() => insightTopics.id),
    pagePath: text('page_path').notNull(),
    views: integer('views').notNull().default(0),
    uniqueViews: integer('unique_views').notNull().default(0),
    country: text('country'),
  },
  (t) => [
    primaryKey({ columns: [t.statDate, t.pagePath] }),
    index('idx_analytics_date').on(t.statDate),
    index('idx_analytics_article').on(t.articleId, t.statDate),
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
export type DiscoverySource = typeof discoverySources.$inferSelect
export type NewDiscoverySource = typeof discoverySources.$inferInsert
export type DiscoveryImport = typeof discoveryImports.$inferSelect
export type NewDiscoveryImport = typeof discoveryImports.$inferInsert
export type DiscoveryIngestion = typeof discoveryIngestion.$inferSelect
export type NewDiscoveryIngestion = typeof discoveryIngestion.$inferInsert
export type DiscoverySolution = typeof discoverySolutions.$inferSelect
export type NewDiscoverySolution = typeof discoverySolutions.$inferInsert

// Discovery 1.0 类型导出
export type DiscoveryContent = typeof discoveryContents.$inferSelect
export type NewDiscoveryContent = typeof discoveryContents.$inferInsert
export type DiscoveryLicense = typeof discoveryLicenses.$inferSelect
export type NewDiscoveryLicense = typeof discoveryLicenses.$inferInsert
export type DiscoveryTranslation = typeof discoveryTranslations.$inferSelect
export type NewDiscoveryTranslation = typeof discoveryTranslations.$inferInsert
export type DiscoveryVersion = typeof discoveryVersions.$inferSelect
export type NewDiscoveryVersion = typeof discoveryVersions.$inferInsert
export type DiscoveryReview = typeof discoveryReviews.$inferSelect
export type NewDiscoveryReview = typeof discoveryReviews.$inferInsert
export type DiscoveryPublishLog = typeof discoveryPublishLogs.$inferSelect
export type NewDiscoveryPublishLog = typeof discoveryPublishLogs.$inferInsert
export type DiscoveryComplaint = typeof discoveryComplaints.$inferSelect
export type NewDiscoveryComplaint = typeof discoveryComplaints.$inferInsert
export type DiscoveryServiceRequest = typeof discoveryServiceRequests.$inferSelect
export type NewDiscoveryServiceRequest = typeof discoveryServiceRequests.$inferInsert
export type DiscoveryStatusLog = typeof discoveryStatusLogs.$inferSelect
export type NewDiscoveryStatusLog = typeof discoveryStatusLogs.$inferInsert

// Insight 1.0 类型导出
export type InsightCategory = typeof insightCategories.$inferSelect
export type NewInsightCategory = typeof insightCategories.$inferInsert
export type InsightTag = typeof insightTags.$inferSelect
export type NewInsightTag = typeof insightTags.$inferInsert
export type InsightAuthor = typeof insightAuthors.$inferSelect
export type NewInsightAuthor = typeof insightAuthors.$inferInsert
export type InsightTopic = typeof insightTopics.$inferSelect
export type NewInsightTopic = typeof insightTopics.$inferInsert
export type InsightArticle = typeof insightArticles.$inferSelect
export type NewInsightArticle = typeof insightArticles.$inferInsert
export type InsightArticleTag = typeof insightArticleTags.$inferSelect
export type NewInsightArticleTag = typeof insightArticleTags.$inferInsert
export type InsightTopicArticle = typeof insightTopicArticles.$inferSelect
export type NewInsightTopicArticle = typeof insightTopicArticles.$inferInsert
export type InsightArticleRevision = typeof insightArticleRevisions.$inferSelect
export type NewInsightArticleRevision = typeof insightArticleRevisions.$inferInsert
export type InsightEditorialReview = typeof insightEditorialReviews.$inferSelect
export type NewInsightEditorialReview = typeof insightEditorialReviews.$inferInsert
export type InsightSource = typeof insightSources.$inferSelect
export type NewInsightSource = typeof insightSources.$inferInsert
export type InsightDiscoveryItem = typeof insightDiscoveryItems.$inferSelect
export type NewInsightDiscoveryItem = typeof insightDiscoveryItems.$inferInsert
export type InsightAiProvider = typeof insightAiProviders.$inferSelect
export type NewInsightAiProvider = typeof insightAiProviders.$inferInsert
export type InsightAiProcessing = typeof insightAiProcessings.$inferSelect
export type NewInsightAiProcessing = typeof insightAiProcessings.$inferInsert
export type InsightAdSlot = typeof insightAdSlots.$inferSelect
export type NewInsightAdSlot = typeof insightAdSlots.$inferInsert
export type InsightSiteConfig = typeof insightSiteConfig.$inferSelect
export type NewInsightSiteConfig = typeof insightSiteConfig.$inferInsert
export type InsightAnalyticsDaily = typeof insightAnalyticsDaily.$inferSelect
export type NewInsightAnalyticsDaily = typeof insightAnalyticsDaily.$inferInsert
