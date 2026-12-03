/**
 * AI INSIGHT — Frontend API Wrapper
 * Migration 0019+
 */

import { request } from './client'

// ============ Types ============

export type Lang = 'zh-CN' | 'en'
export type ArticleStatus = 'drafted' | 'fact_check' | 'reviewed' | 'published' | 'updated' | 'withdrawn'
export type SourceType = 'rss' | 'api' | 'blog' | 'official_news' | 'arxiv'

export interface InsightCategory {
  id: string; slug: string; nameZh: string; nameEn: string;
  descriptionZh?: string; descriptionEn?: string; sortOrder: number;
}

export interface InsightAuthor {
  id: string; slug: string; displayNameZh: string; displayNameEn: string;
  bioZh?: string; bioEn?: string; avatarUrl?: string; role: string;
}

export interface InsightTag {
  id: string; slug: string; nameZh: string; nameEn: string; usageCount: number;
}

export interface InsightTopic {
  id: string; slug: string; titleZh: string; titleEn: string;
  summaryZh?: string; summaryEn?: string; coverImage?: string;
  status: string; isFeatured: number; articleCount: number;
}

export interface InsightArticle {
  id: string; slug: string; lang: Lang; categoryId: string; authorId: string;
  title: string; summary: string; bodyMarkdown?: string; bodyHtml?: string;
  canonicalId: string; coverImage?: string; coverCaption?: string;
  articleStatus: ArticleStatus; isFeatured: number; isBreaking: number;
  readingTimeMin?: number; wordCount?: number;
  seoTitle?: string; seoDescription?: string; noindex: number;
  viewCount: number; bookmarkCount: number; topicId?: string | null;
  publishedAt?: string;
  category?: { id: string; nameZh: string; nameEn: string };
  author?: InsightAuthor;
  topic?: InsightTopic | null;
  tags?: InsightTag[];
}

export interface InsightSource {
  id: string; slug: string; name: string; sourceType: SourceType;
  websiteUrl: string; feedUrl?: string; enabled: number;
  lastStatus?: string; lastError?: string; totalItems: number;
}

export interface DiscoveryItem {
  id: string; sourceId: string; externalId?: string; externalUrl: string;
  externalTitle?: string; externalSummary?: string; collectedAt: string;
  hash: string; discoveryStatus: string; retryCount: number;
  fetchStatus?: string; fetchError?: string;
  source?: { id: string; name: string };
}

export interface InsightAiProvider {
  id: string; slug: string; name: string; providerType: string;
  apiEndpoint: string; modelName: string; isDefault: number; enabled: number;
}

export interface InsightAdSlot {
  id: string; slotKey: string; slotNameZh: string; slotNameEn: string;
  position: string; pageType: string; content?: string; isActive: number;
  isSponsored: number; sponsorName?: string;
}

// ============ Public API ============

export interface InsightListParams {
  page?: number; limit?: number; q?: string;
  lang?: Lang; category?: string; topic?: string; tag?: string;
}

export interface InsightListResponse<T> {
  items: T[]; total: number; page: number; limit: number;
}

export async function fetchInsightHome(lang: Lang) {
  return await request<{
    featured: InsightArticle | null;
    latest: InsightArticle[];
    deepDive: InsightArticle[];
    modelDynamics: InsightArticle[];
    industry: InsightArticle[];
    topics: InsightTopic[];
    categories: InsightCategory[];
  }>(`/api/insight/home?lang=${encodeURIComponent(lang)}`)
}

export async function fetchInsightArticles(params: InsightListParams) {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => { if (v) qs.set(k, String(v)) })
  return await request<InsightListResponse<InsightArticle>>(`/api/insight/articles?${qs}`)
}

export async function fetchInsightArticle(lang: Lang, slug: string) {
  return await request<{
    article: InsightArticle;
    related: InsightArticle[];
    hreflang: { zhCN?: string; en?: string };
    breadcrumbs: Array<{ name: string; url?: string }>;
  }>(`/api/insight/articles/${encodeURIComponent(lang)}/${encodeURIComponent(slug)}`)
}

export async function fetchInsightCategories() {
  return await request<{ categories: InsightCategory[] }>('/api/insight/categories')
}

export async function fetchInsightCategory(slug: string, lang?: Lang) {
  const qs = lang ? `?lang=${lang}` : ''
  return await request<{ category: InsightCategory; articles: InsightListResponse<InsightArticle> }>(
    `/api/insight/categories/${encodeURIComponent(slug)}${qs}`
  )
}

export async function fetchInsightTopics(lang?: Lang) {
  const qs = lang ? `?lang=${lang}` : ''
  return await request<{ topics: InsightTopic[] }>(`/api/insight/topics${qs}`)
}

export async function fetchInsightTopic(slug: string, lang?: Lang) {
  const qs = lang ? `?lang=${lang}` : ''
  return await request<{
    topic: InsightTopic; articles: InsightArticle[];
  }>(`/api/insight/topics/${encodeURIComponent(slug)}${qs}`)
}

export async function fetchInsightAuthor(slug: string, lang?: Lang) {
  const qs = lang ? `?lang=${lang}` : ''
  return await request<{ author: InsightAuthor; articles: InsightListResponse<InsightArticle> }>(
    `/api/insight/authors/${encodeURIComponent(slug)}${qs}`
  )
}

export async function searchInsight(params: { q: string; lang?: Lang; category?: string; page?: number; limit?: number }) {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => { if (v) qs.set(k, String(v)) })
  return await request<InsightListResponse<InsightArticle>>(`/api/insight/search?${qs}`)
}

export async function fetchInsightAdSlots(pageType: string, position?: string) {
  const qs = position ? `?page_type=${pageType}&position=${position}` : `?page_type=${pageType}`
  return await request<{ slots: InsightAdSlot[] }>(`/api/insight/ad-slots${qs}`)
}

// ============ Admin API ============

export async function fetchAdminInsightStatsOverview() {
  return await request<{
    totalArticles: number; publishedArticles: number;
    byCategory: Array<{ categoryId: string; nameZh: string; nameEn: string; count: number }>;
    byStatus: Array<{ status: string; count: number }>;
    byLang: Array<{ lang: string; count: number }>;
    pendingReview: number;
    todayViews: number;
    activeSources: number;
  }>('/api/admin/insight/stats/overview')
}

export async function fetchAdminInsightArticles(query?: Record<string, unknown>) {
  return await request<InsightListResponse<any>>('/api/admin/insight/articles', { query: query as any })
}

export async function createInsightArticle(input: Record<string, unknown>) {
  return await request<{ article: InsightArticle }>('/api/admin/insight/articles', { method: 'POST', body: input })
}

export async function updateInsightArticle(id: string, input: Record<string, unknown>) {
  return await request<{ article: InsightArticle }>(`/api/admin/insight/articles/${id}`, { method: 'PATCH', body: input })
}

export async function changeArticleStatus(id: string, toStatus: string, note?: string) {
  return await request(`/api/admin/insight/articles/${id}/status`, { method: 'POST', body: { to_status: toStatus, note } })
}

export async function publishInsightArticle(id: string) {
  return await request(`/api/admin/insight/articles/${id}/publish`, { method: 'POST' })
}

export async function withdrawInsightArticle(id: string, reason?: string) {
  return await request(`/api/admin/insight/articles/${id}/withdraw`, { method: 'POST', body: { reason } })
}

export async function fetchAdminInsightSources() {
  return await request<{ sources: InsightSource[] }>('/api/admin/insight/sources')
}

export async function createInsightSource(input: Record<string, unknown>) {
  return await request('/api/admin/insight/sources', { method: 'POST', body: input })
}

export async function toggleInsightSource(id: string, enabled: boolean) {
  return await request(`/api/admin/insight/sources/${id}/toggle`, { method: 'PATCH', body: { enabled } })
}

export async function triggerInsightDiscovery(sourceId: string, maxItems?: number) {
  return await request(`/api/admin/insight/sources/${sourceId}/discover`, { method: 'POST', body: { max_items: maxItems ?? 20 } })
}

export async function fetchAdminDiscoveryItems(query?: Record<string, unknown>) {
  return await request<InsightListResponse<DiscoveryItem>>('/api/admin/insight/discovery', { query: query as any })
}

export async function promoteDiscoveryItem(itemId: string, input: Record<string, unknown>) {
  return await request<{ article_id: string }>(`/api/admin/insight/discovery/${itemId}/promote`, { method: 'POST', body: input })
}

export async function fetchAdminInsightProviders() {
  return await request<{ providers: InsightAiProvider[] }>('/api/admin/insight/ai-providers')
}

export async function callAiOnArticle(articleId: string, input: Record<string, unknown>) {
  return await request<{ processing_id: string; output: string; tokens_used: number }>(
    `/api/admin/insight/articles/${articleId}/ai`, { method: 'POST', body: input }
  )
}

export async function confirmAiProcessing(processingId: string, acceptedText?: string) {
  return await request(`/api/admin/insight/ai-processings/${processingId}/confirm`, { method: 'POST', body: { accepted_text: acceptedText } })
}

export async function fetchAdminInsightAdSlots() {
  return await request<{ slots: InsightAdSlot[] }>('/api/admin/insight/ad-slots')
}

export async function fetchAdminInsightCategories() {
  return await request<{ categories: InsightCategory[] }>('/api/admin/insight/categories')
}

export async function fetchAdminInsightTags() {
  return await request<{ tags: InsightTag[] }>('/api/admin/insight/tags')
}

export async function fetchAdminInsightAuthors() {
  return await request<{ authors: InsightAuthor[] }>('/api/admin/insight/authors')
}

export async function fetchAdminInsightTopics() {
  return await request<{ topics: InsightTopic[] }>('/api/admin/insight/topics')
}
