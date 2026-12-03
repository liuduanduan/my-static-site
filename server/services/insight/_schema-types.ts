/**
 * insight_* 表的临时类型占位。
 * Migration 0019 完成后，本文件会被 server/db/schema.ts 中导出的正式类型取代。
 * 所有 service 从本文件 import，以便后续统一替换。
 */

export type InsightArticleStatus = 'drafted' | 'fact_check' | 'reviewed' | 'published' | 'updated' | 'withdrawn'

export interface InsightArticle {
  id: string
  canonicalId: string
  lang: 'zh-CN' | 'en'
  slug: string
  categoryId: string
  topicId: string | null
  authorId: string
  title: string
  summary: string
  bodyMarkdown: string
  bodyHtml: string | null
  status: InsightArticleStatus
  publishedAt: string | null
  scheduledAt: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  coverImage: string | null
  coverCaption: string | null
  primarySource: string | null
  secondarySources: string | null
  readingTimeMin: number | null
  wordCount: number | null
  isFeatured: number
  isBreaking: number
  viewCount: number
  seoTitle: string | null
  seoDescription: string | null
  revisionNo: number
}

export interface InsightCategory {
  id: string
  slug: string
  name: string
  nameTranslations: string
  description: string | null
  sortOrder: number
  isActive: number
  createdAt: string
  updatedAt: string
}

export interface InsightTag {
  id: string
  slug: string
  name: string
  description: string | null
  createdAt: string
}

export interface InsightAuthor {
  id: string
  userId: string | null
  name: string
  displayNameEn: string | null
  bioZh: string | null
  bioEn: string | null
  avatarUrl: string | null
  isActive: number
  createdAt: string
  updatedAt: string
}

export interface InsightTopic {
  id: string
  slug: string
  name: string
  description: string | null
  categoryId: string | null
  isActive: number
  createdAt: string
  updatedAt: string
}

export interface InsightArticleTag {
  articleId: string
  tagId: string
  createdAt: string
}

export interface InsightSource {
  id: string
  sourceName: string
  parserType: 'rss' | 'api' | 'arxiv' | 'manual'
  sourceUrl: string
  apiEndpoint: string | null
  apiKeyEnv: string | null
  config: string
  enabled: number
  lastCheckedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface InsightDiscoveryItem {
  id: string
  sourceId: string
  title: string
  titleHash: string
  url: string
  urlHash: string
  dedupeHash: string
  summary: string | null
  author: string | null
  contentHash: string
  discoveryStatus: 'new' | 'duplicated' | 'promoted' | 'rejected'
  deduplicatedBy: string | null
  language: string
  itemMetadata: string | null
  originalCreatedAt: string | null
  collectedAt: string
  createdAt: string
  updatedAt: string
}

export interface InsightArticleRevision {
  id: string
  articleId: string
  versionNo: number
  changeType: 'create' | 'edit' | 'publish' | 'withdraw' | 'restore' | 'status_change'
  title: string
  bodyMarkdown: string
  bodyHtml: string | null
  summary: string | null
  diffSummary: string | null
  editorId: string | null
  createdAt: string
}

export interface InsightEditorialReview {
  id: string
  articleId: string
  reviewerId: string
  reviewType: 'fact_check' | 'content_quality' | 'final'
  decision: 'approve' | 'request_changes' | 'reject'
  comment: string | null
  reviewedAt: string
  createdAt: string
}

export interface InsightAiProvider {
  id: string
  name: string
  apiEndpoint: string
  apiKeyEnv: string
  modelName: string
  enabled: number
  isDefault: number
  createdAt: string
  updatedAt: string
}

export interface InsightAiProcessing {
  id: string
  articleId: string
  providerId: string
  processingType: 'summary' | 'classify' | 'title' | 'outline' | 'seo' | 'translate'
  inputText: string | null
  outputText: string
  tokensUsed: number
  cost: number
  status: 'pending' | 'completed' | 'failed'
  userConfirmed: number
  errorMessage: string | null
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

export interface InsightAdSlot {
  id: string
  slotKey: string
  pageType: string
  position: string
  title: string
  htmlContent: string
  imageUrl: string | null
  linkUrl: string | null
  startAt: string | null
  endAt: string | null
  isActive: number
  createdAt: string
  updatedAt: string
}

export interface InsightDailyStat {
  id: string
  statDate: string
  articleId: string | null
  categoryId: string | null
  viewCount: number
  uniqueViewCount: number
  shareCount: number
  clickCount: number
  updatedAt: string
}

export interface InsightSiteConfig {
  configKey: string
  configValue: string
  configType: 'string' | 'number' | 'boolean' | 'json'
  description: string | null
  updatedBy: string | null
  updatedAt: string
}
