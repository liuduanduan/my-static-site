/**
 * SOLVE ONE — Admin Discovery API 封装
 */

import { request } from './client'

export interface DiscoverySourceRow {
  id: string
  sourceName: string
  sourceType: 'stack_exchange' | 'zhihu' | 'github_issues' | 'reddit' | 'other'
  websiteUrl: string
  apiEndpoint: string | null
  permissionStatus: 'allowed' | 'restricted' | 'prohibited'
  commercialUseAllowed: number
  apiTermsUrl: string | null
  contentLicensePolicy: string | null
  enabled: number
  config: string
  lastCheckedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface DiscoveryImportRow {
  id: string
  sourceId: string
  sourcePostId: string
  sourceUrl: string
  sourceAuthor: string | null
  sourceAuthorUrl: string | null
  sourceTitle: string | null
  sourceScore: number | null
  sourceAnswerCount: number | null
  collectedAt: string
  permissionStatus: string
  contentLicense: string | null
  importMode: string
  reviewStatus: 'pending' | 'approved' | 'rejected' | 'dismissed'
  reviewedBy: string | null
  reviewedAt: string | null
  dismissalReason: string | null
  problemId: string | null
  createdAt: string
  source?: DiscoverySourceRow | null
}

export interface DiscoveryIngestionRow {
  id: string
  sourceId: string
  triggeredBy: string | null
  triggeredAt: string
  paramsJson: string
  apiEndpoint: string | null
  apiVersion: string | null
  itemsTotal: number | null
  itemsCollected: number | null
  itemsRejected: number | null
  durationMs: number | null
  status: 'completed' | 'partial' | 'failed'
  errorMessage: string | null
  cursorPosition: string | null
  createdAt: string
  source?: DiscoverySourceRow | null
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  limit: number
}

// ============ Sources ============

export async function fetchAdminDiscoverySources() {
  return await request<{ sources: DiscoverySourceRow[] }>('/api/admin/discovery/sources')
}

export async function createDiscoverySource(input: Partial<DiscoverySourceRow>) {
  return await request<{ source: DiscoverySourceRow }>('/api/admin/discovery/sources', {
    method: 'POST', body: input,
  })
}

export async function updateDiscoverySource(id: string, input: Partial<DiscoverySourceRow>) {
  return await request<{ source: DiscoverySourceRow }>(`/api/admin/discovery/sources/${id}`, {
    method: 'PATCH', body: input,
  })
}

export async function toggleDiscoverySource(id: string, enabled: boolean) {
  return await request<{ source: DiscoverySourceRow }>(`/api/admin/discovery/sources/${id}/toggle`, {
    method: 'PATCH', query: { enabled },
  })
}

export async function triggerDiscovery(id: string, params: Record<string, unknown> = {}) {
  return await request<{
    ingestion_id: string; source: string; total_available: number; collected: number;
    rejected: number; duration_ms: number; cursor_position: string | undefined
  }>(`/api/admin/discovery/sources/${id}/trigger`, {
    method: 'POST', body: params,
  })
}

// ============ Imports ============

export async function fetchAdminDiscoveryImports(query?: Record<string, unknown>) {
  return await request<Paginated<DiscoveryImportRow>>('/api/admin/discovery/imports', { query: query as any })
}

export async function fetchAdminDiscoveryImport(id: string) {
  return await request<DiscoveryImportRow>(`/api/admin/discovery/imports/${id}`)
}

export async function reviewDiscoveryImport(id: string, decision: 'approve' | 'reject', input?: {
  import_mode?: 'link_only' | 'full' | 'translated'; reason?: string; noindex?: boolean;
}) {
  return await request<{ import: DiscoveryImportRow }>(`/api/admin/discovery/imports/${id}/review`, {
    method: 'POST', body: { decision, ...input },
  })
}

export async function dismissDiscoveryImport(id: string, reason: string) {
  return await request<{ import: DiscoveryImportRow }>(`/api/admin/discovery/imports/${id}/dismiss`, {
    method: 'POST', body: { reason },
  })
}

export async function manualDiscoveryEntry(input: {
  source_type: 'zhihu' | 'github_issues' | 'other'
  source_url: string
  source_post_id: string
  title: string
  summary?: string
  source_author?: string
  source_author_url?: string
  content_license?: string
  license_url?: string
  original_created_at?: string
  permission_status?: 'link_only' | 'pending_review'
  import_mode?: 'link_only' | 'full'
  commercial_use_allowed?: boolean
}) {
  return await request<{ id: string; sourceId: string }>('/api/admin/discovery/imports/manual', {
    method: 'POST', body: input,
  })
}

// ============ Ingestion ============

export async function fetchAdminDiscoveryIngestion(query?: Record<string, unknown>) {
  return await request<Paginated<DiscoveryIngestionRow>>('/api/admin/discovery/ingestion', { query: query as any })
}

export async function retryDiscoveryIngestion(id: string) {
  return await request(`/api/admin/discovery/ingestion/${id}/retry`, { method: 'POST' })
}

// ============ Contents（Discovery 1.0） ============

export interface DiscoveryContentRow {
  id: string
  contentType: string
  discoverySourceId: string | null
  sourceImportId: string | null
  problemId: string | null
  sourcePostId: string | null
  sourceUrl: string | null
  sourceAuthor: string | null
  sourceAuthorUrl: string | null
  title: string
  body: string | null
  editedBody: string | null
  originalBody: string | null
  language: string
  translatedTitle: string | null
  translatedBody: string | null
  permissionStatus: string
  contentLicense: string | null
  licenseVersion: string | null
  licenseUrl: string | null
  attributionText: string | null
  contentStatus: string
  publishedAt: string | null
  hiddenAt: string | null
  takenDownAt: string | null
  sourceScore: number | null
  sourceAnswerCount: number | null
  sourceViewCount: number | null
  categorySlug: string | null
  tags: string[]
  isFeatured: number
  slug: string
  metaDescription: string | null
  noindex: number
  viewCount: number
  bookmarkCount: number
  serviceRequestCount: number
  collectedAt: string
  createdAt: string
  updatedAt: string
  source?: DiscoverySourceRow | null
  // 详情聚合
  versions?: DiscoveryVersionRow[]
  translations?: DiscoveryTranslationRow[]
  licenses?: DiscoveryLicenseRow[]
  statusLogs?: DiscoveryStatusLogRow[]
  publishLogs?: DiscoveryPublishLogRow[]
}

export interface DiscoveryVersionRow {
  id: string; contentId: string; versionNo: number; editedBody: string | null;
  editedTitle: string | null; diffSummary: string | null; changeType: string;
  editedBy: string | null; editedAt: string;
}
export interface DiscoveryTranslationRow {
  id: string; contentId: string; languageCode: string; title: string | null;
  body: string | null; isAi: number; createdBy: string | null; createdAt: string;
}
export interface DiscoveryLicenseRow {
  id: string; contentId: string; proofType: string; proofUrl: string | null;
  proofText: string | null; verifiedBy: string | null; verifiedAt: string | null;
  notes: string | null; createdAt: string;
}
export interface DiscoveryStatusLogRow {
  id: string; contentId: string; fromStatus: string | null; toStatus: string;
  actorId: string | null; action: string; createdAt: string;
}
export interface DiscoveryPublishLogRow {
  id: string; contentId: string; action: string; actorId: string | null;
  note: string | null; actedAt: string;
}

export interface DiscoveryComplaintRow {
  id: string; contentId: string; reporterId: string | null; complaintType: string;
  reason: string; status: string; handlingAction: string | null; handledBy: string | null;
  handledAt: string | null; createdAt: string; updatedAt: string;
}
export interface DiscoveryServiceRequestRow {
  id: string; contentId: string; userId: string | null; serviceType: string;
  description: string; contact: string | null; status: string;
  handlerId: string | null; handledAt: string | null; createdAt: string; updatedAt: string;
}

export interface DiscoveryStatsOverview {
  totalContents: number
  byContentType: Array<{ contentType: string; count: number }>
  byContentStatus: Array<{ contentStatus: string; count: number }>
  byPermissionStatus: Array<{ permissionStatus: string; count: number }>
  perSource: Array<{
    sourceId: string; sourceName: string; permissionStatus: string; enabled: number;
    discovered: number; approved: number; published: number; takedown: number;
  }>
  serviceRequests: number
  openComplaints: number
}

export async function fetchAdminDiscoveryContents(query?: Record<string, unknown>) {
  return await request<Paginated<DiscoveryContentRow>>('/api/admin/discovery/contents', { query: query as any })
}
export async function fetchAdminDiscoveryContent(id: string) {
  return await request<{ content: DiscoveryContentRow }>(`/api/admin/discovery/contents/${id}`)
}
export async function updateDiscoveryContent(id: string, input: Record<string, unknown>) {
  return await request<{ content: DiscoveryContentRow }>(`/api/admin/discovery/contents/${id}`, {
    method: 'PATCH', body: input,
  })
}
export async function classifyDiscoveryContent(id: string, categorySlug: string, tags: string[] = []) {
  return await request(`/api/admin/discovery/contents/${id}/classify`, {
    method: 'POST', body: { category_slug: categorySlug, tags },
  })
}
export async function translateDiscoveryContent(id: string, languageCode: string, title?: string, body?: string, isAi = 0) {
  return await request(`/api/admin/discovery/contents/${id}/translate`, {
    method: 'POST', body: { language_code: languageCode, title, body, is_ai: isAi },
  })
}
export async function recordLicenseProofOnContent(id: string, input: { proof_type: string; proof_url?: string; proof_text?: string; notes?: string }) {
  return await request(`/api/admin/discovery/contents/${id}/license-proof`, { method: 'POST', body: input })
}
export async function publishDiscoveryContent(id: string) {
  return await request(`/api/admin/discovery/contents/${id}/publish`, { method: 'POST' })
}
export async function hideDiscoveryContent(id: string, reason: string) {
  return await request(`/api/admin/discovery/contents/${id}/hide`, { method: 'POST', body: { reason } })
}
export async function takedownDiscoveryContent(id: string, reason: string) {
  return await request(`/api/admin/discovery/contents/${id}/takedown`, { method: 'POST', body: { reason } })
}
export async function restoreDiscoveryContent(id: string) {
  return await request(`/api/admin/discovery/contents/${id}/restore`, { method: 'POST' })
}
export async function approveImportAsContent(importId: string, contentType: string, importMode: string) {
  return await request<{ content_id: string }>(`/api/admin/discovery/imports/${importId}/approve-as-content`, {
    method: 'POST', body: { content_type: contentType, import_mode: importMode },
  })
}
export async function fetchAdminDiscoveryContentVersions(id: string) {
  return await request<DiscoveryVersionRow[]>(`/api/admin/discovery/contents/${id}/versions`)
}
export async function fetchAdminDiscoveryContentTranslations(id: string) {
  return await request<DiscoveryTranslationRow[]>(`/api/admin/discovery/contents/${id}/translations`)
}
export async function fetchAdminDiscoveryContentLicenses(id: string) {
  return await request<DiscoveryLicenseRow[]>(`/api/admin/discovery/contents/${id}/licenses`)
}
export async function fetchAdminDiscoveryContentStatusLogs(id: string) {
  return await request<DiscoveryStatusLogRow[]>(`/api/admin/discovery/contents/${id}/status-logs`)
}

// ============ Complaints ============

export async function fetchAdminDiscoveryComplaints(query?: Record<string, unknown>) {
  return await request<Paginated<DiscoveryComplaintRow>>('/api/admin/discovery/complaints', { query: query as any })
}
export async function fetchAdminDiscoveryComplaint(id: string) {
  return await request<DiscoveryComplaintRow>(`/api/admin/discovery/complaints/${id}`)
}
export async function handleDiscoveryComplaint(id: string, status: string, handlingAction?: string) {
  return await request(`/api/admin/discovery/complaints/${id}/handle`, {
    method: 'POST', body: { status, handling_action: handlingAction },
  })
}

// ============ Service Requests ============

export async function fetchAdminDiscoveryServiceRequests(query?: Record<string, unknown>) {
  return await request<Paginated<DiscoveryServiceRequestRow>>('/api/admin/discovery/service-requests', { query: query as any })
}
export async function handleDiscoveryServiceRequest(id: string, status: string) {
  return await request(`/api/admin/discovery/service-requests/${id}/handle`, {
    method: 'POST', body: { status },
  })
}

// ============ Stats ============

export async function fetchAdminDiscoveryStatsOverview() {
  return await request<DiscoveryStatsOverview>('/api/admin/discovery/stats/overview')
}
export async function fetchAdminDiscoveryStatsSources() {
  return await request<Array<{
    id: string; source_name: string; source_type: string; website_url: string;
    permission_status: string; enabled: number; commercial_use_allowed: number;
    discovered: number; approved: number; published: number; takedown: number;
  }>>('/api/admin/discovery/stats/sources')
}
