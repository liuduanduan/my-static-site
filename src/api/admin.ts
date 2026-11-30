import { request } from './client'

export interface DashboardStats {
  users: { total: number; active: number; suspended: number; today: number }
  problems: { total: number; open: number; inProgress: number; solved: number; unresolved: number; today: number }
  solutions: { total: number; verified: number; accepted: number; today: number }
  verifications: {
    total: number; submitted: number; confirmed: number; rejected: number
    passed: number; failed: number; partial: number
  }
  reports: { total: number; pending: number }
  ai: { calls: number; success: number; errors: number; blocked: number; tokens: number }
  trend: { date: string; users: number; problems: number }[]
}

export interface AdminUserRow {
  id: string
  username: string
  email: string | null
  displayName: string
  avatarUrl: string | null
  role: 'user' | 'moderator' | 'admin'
  status: 'active' | 'suspended'
  reputation: number
  emailVerifiedAt: string | null
  createdAt: string
  lastLoginAt: string | null
  problems: number
  solutions: number
}

export interface AdminContentRow {
  id: string
  type: 'problem' | 'solution' | 'comment'
  title: string | null
  excerpt: string
  status: string
  authorId: string
  authorUsername: string
  authorDisplayName: string
  createdAt: string
  deletedAt: string | null
  problemId?: string
  solutionId?: string | null
  reportCount: number
}

export interface AdminReportRow {
  id: string
  targetType: string
  targetId: string
  reason: string
  details: string | null
  status: 'pending' | 'resolved' | 'dismissed'
  resolutionNote: string | null
  resolvedAt: string | null
  createdAt: string
  reporter: { id: string; username: string; displayName: string; avatarUrl: string | null }
  resolvedBy: string | null
}

export interface AdminCategory {
  id: string
  slug: string
  name: string
  nameTranslations: string
  description: string | null
  sortOrder: number
  isActive: boolean
  problemCount: number
}

export interface AdminTag {
  id: string
  slug: string
  name: string
  description: string | null
  usageCount: number
}

export function fetchDashboard(): Promise<DashboardStats> {
  return request('/api/admin/dashboard')
}

export function fetchAdminUsers(params: {
  page?: number; limit?: number; q?: string; role?: string; status?: string
} = {}) {
  return request<{
    items: AdminUserRow[]
    pagination: { page: number; limit: number; total: number; totalPages: number }
  }>('/api/admin/users', { query: params })
}

export function setUserStatus(
  id: string,
  status: 'active' | 'suspended',
  reason?: string,
): Promise<{ user: { id: string; status: string } }> {
  return request(`/api/admin/users/${id}/status`, {
    method: 'PATCH',
    body: reason ? { status, reason } : { status },
  })
}

export function changeUserRole(id: string, role: 'user' | 'moderator' | 'admin'): Promise<{ user: { id: string } }> {
  return request(`/api/admin/users/${id}/role`, { method: 'PATCH', body: { role } })
}

export function fetchAdminContent(params: {
  page?: number; limit?: number; type?: string; q?: string; state?: 'visible' | 'hidden'
} = {}) {
  return request<{
    items: AdminContentRow[]
    pagination: { page: number; limit: number; total: number; totalPages: number }
  }>('/api/admin/content', { query: params })
}

export function moderateContent(
  type: 'problem' | 'solution' | 'comment',
  id: string,
  action: 'hide' | 'restore',
  reason: string,
): Promise<{ ok: boolean; changed: boolean }> {
  return request(`/api/admin/content/${type}/${id}/moderate`, {
    method: 'POST',
    body: { action, reason },
  })
}

export function fetchAdminReports(params: { page?: number; limit?: number; status?: string } = {}) {
  return request<{
    items: AdminReportRow[]
    pagination: { page: number; limit: number; total: number; totalPages: number }
  }>('/api/admin/reports', { query: params })
}

export function resolveReport(
  id: string,
  action: 'resolve' | 'dismiss',
  note?: string,
): Promise<{ report: { id: string; status: string } }> {
  return request(`/api/admin/reports/${id}`, {
    method: 'PATCH',
    body: note ? { action, note } : { action },
  })
}

export function fetchAdminCategories(): Promise<{ items: AdminCategory[] }> {
  return request('/api/admin/categories')
}

export function createCategory(payload: {
  slug: string
  name: string
  description?: string
  sort_order?: number
  is_active?: boolean
}): Promise<{ category: { id: string } }> {
  return request('/api/admin/categories', { method: 'POST', body: payload })
}

export function updateCategory(
  id: string,
  payload: Partial<{ name: string; description: string; sort_order: number; is_active: boolean }>,
): Promise<{ ok: boolean }> {
  return request(`/api/admin/categories/${id}`, { method: 'PATCH', body: payload })
}

export function fetchAdminTags(): Promise<{ items: AdminTag[] }> {
  return request('/api/admin/tags')
}

export function createTag(payload: { slug: string; name: string }): Promise<{ tag: { id: string } }> {
  return request('/api/admin/tags', { method: 'POST', body: payload })
}

export function mergeTags(sourceId: string, targetId: string): Promise<{ ok: boolean }> {
  return request('/api/admin/tags/merge', {
    method: 'POST',
    body: { source_id: sourceId, target_id: targetId },
  })
}

export function fetchDeletionRequests(status: 'pending' | 'cancelled' | 'completed' = 'pending') {
  return request<{
    items: {
      id: string
      userId: string
      reason: string | null
      status: string
      note: string | null
      processedAt: string | null
      createdAt: string
      username: string
      email: string
      displayName: string
    }[]
  }>('/api/admin/deletion-requests', { query: { status } })
}

export function completeDeletionRequest(id: string, note?: string): Promise<{ ok: boolean }> {
  return request(`/api/admin/deletion-requests/${id}/complete`, {
    method: 'POST',
    body: note ? { note } : {},
  })
}
