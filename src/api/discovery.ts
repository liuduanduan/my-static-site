/**
 * SOLVE ONE — Discovery 公开 API 封装（Discovery 1.0 完整入口）
 */

import { request } from './client'

// ============ Discovery 1.0 新增类型 ============

export type ContentType = 'raw_external' | 'imported_external' | 'solvedited' | 'solveoriginal'
export type ContentStatus =
  | 'discovered' | 'classified' | 'deduplicated' | 'permission_pending'
  | 'approved' | 'link_only' | 'rejected' | 'edited' | 'reviewed'
  | 'published' | 'updated' | 'hidden' | 'takedown'

export interface PublicDiscoveryContent {
  id: string
  contentType: ContentType
  discoverySourceId: string | null
  sourceImportId: string | null
  problemId: string | null
  sourcePostId: string | null
  sourceUrl: string | null
  sourceAuthor: string | null
  sourceAuthorUrl: string | null
  title: string
  body: string | null              // 原文（raw_external / imported_external）
  editedBody: string | null        // SOLVE ONE 编辑整理版
  originalBody: string | null      // solveoriginal 独立原创
  language: string
  translatedTitle: string | null
  translatedBody: string | null
  translationAi: number
  contentLicense: string | null
  licenseVersion: string | null
  licenseUrl: string | null
  attributionText: string | null
  sourceScore: number | null
  sourceAnswerCount: number | null
  sourceViewCount: number | null
  sourceScoreUpdatedAt: string | null
  categorySlug: string | null
  tags: string[]
  isFeatured: number
  slug: string
  metaDescription: string | null
  noindex: number
  viewCount: number
  bookmarkCount: number
  collectedAt: string
  createdAt: string
  updatedAt: string
  // 关联（展开）
  source?: {
    id: string
    sourceName: string
    sourceType: string
    websiteUrl: string
  } | null
  // 可选内部字段（admin 可见）
  permissionStatus?: string
  contentStatus?: ContentStatus
}

export interface PublicDiscoverSourcesListItem {
  id: string
  sourceName: string
  sourceType: string
  websiteUrl: string
  permissionStatus: string
  contentLicensePolicy: string | null
  commercialUseAllowed: number
  counts?: {
    discovered: number
    approved: number
    published: number
    takedown: number
  }
}

// ============ Discover 公开入口函数 ============

export interface DiscoverListParams {
  page?: number
  limit?: number
  content_type?: ContentType
  category_slug?: string
  source_id?: string
  language?: string
  q?: string
  sort?: 'source_score' | 'published_at' | 'view_count' | 'created_at'
}

export interface DiscoverListResponse {
  items: PublicDiscoveryContent[]
  total: number
  page: number
  limit: number
}

export async function fetchDiscoverProblems(params?: DiscoverListParams) {
  const qs = new URLSearchParams()
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null) qs.set(k, String(v))
    })
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return await request<DiscoverListResponse>(`/api/discovery/problems${suffix}`)
}

export async function fetchDiscoverProblem(idOrSlug: string) {
  return await request<{ content: PublicDiscoveryContent }>(`/api/discovery/problems/${idOrSlug}`)
}

export async function fetchDiscoverByCategory(slug: string, params?: DiscoverListParams) {
  const qs = new URLSearchParams()
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null) qs.set(k, String(v))
    })
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return await request<DiscoverListResponse>(`/api/discovery/categories/${slug}${suffix}`)
}

export async function fetchDiscoverSources() {
  return await request<{ sources: PublicDiscoverSourcesListItem[] }>('/api/discovery/sources')
}

export async function fetchDiscoverSource(id: string) {
  return await request<{ source: PublicDiscoverSourcesListItem; contents: DiscoverListResponse }>(`/api/discovery/sources/${id}`)
}

export async function bookmarkDiscoverContent(id: string) {
  return await request<{ ok: true }>(`/api/discovery/problems/${id}/bookmark`, { method: 'POST' })
}

export interface ServiceRequestInput {
  service_type: 'diagnosis' | 'implementation' | 'consultation' | 'other'
  description: string
  contact?: string
}

export async function submitServiceRequest(id: string, input: ServiceRequestInput) {
  return await request<{ id: string }>(`/api/discovery/problems/${id}/service-request`, {
    method: 'POST', body: input,
  })
}

export async function fetchRelatedDiscoverContent(id: string) {
  return await request<{ items: PublicDiscoveryContent[] }>(`/api/discovery/problems/${id}/related`)
}

// ============ 旧端点（保留兼容） ============

export interface PublicDiscoverySource {
  id: string
  sourceName: string
  sourceType: string
  websiteUrl: string
  permissionStatus: string
  contentLicensePolicy: string | null
}

export interface PublicDiscoveryImport {
  id: string
  sourceId: string
  sourceUrl: string
  sourceAuthor: string | null
  sourceAuthorUrl: string | null
  originalCreatedAt: string | null
  sourceScore: number | null
  sourceScoreUpdatedAt: string | null
  contentLicense: string | null
  licenseVersion: string | null
  licenseUrl: string | null
  attributionText: string | null
  importMode: string
  collectedAt: string
  problemId: string | null
  source: { id: string; sourceName: string; sourceType: string; websiteUrl: string } | null
}

export async function fetchDiscoverySources() {
  return await request<{ sources: PublicDiscoverySource[] }>('/api/discovery/sources')
}

export async function fetchDiscoveryImport(id: string) {
  return await request<{ import: PublicDiscoveryImport }>(`/api/discovery/imports/${id}`)
}
