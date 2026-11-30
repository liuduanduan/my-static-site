import { request } from './client'

export type NotificationType =
  | 'problem.solution_created'
  | 'problem.comment_created'
  | 'comment.reply'
  | 'solution.comment_created'
  | 'solution.accepted'
  | 'solution.verification_passed'
  | 'solution.verification_failed'
  | 'content.moderated'
  | 'report.resolved'
  | 'security.alert'

export interface AppNotification {
  id: string
  type: NotificationType
  targetType: string | null
  targetId: string | null
  data: Record<string, unknown>
  readAt: string | null
  unread: boolean
  createdAt: string
  actor: { username: string; displayName: string | null; avatarUrl: string | null } | null
}

export function fetchNotifications(params: { page?: number; limit?: number; unread?: boolean } = {}) {
  return request<{
    items: AppNotification[]
    pagination: { page: number; limit: number; total: number; totalPages: number }
  }>('/api/notifications', {
    query: { page: params.page, limit: params.limit, unread: params.unread ? 'true' : undefined },
  })
}

export function fetchUnreadCount(): Promise<{ unread: number }> {
  return request('/api/notifications/count')
}

export function markNotificationRead(id: string): Promise<{ ok: boolean }> {
  return request(`/api/notifications/${id}/read`, { method: 'POST' })
}

export function markAllNotificationsRead(): Promise<{ updated: number }> {
  return request('/api/notifications/read-all', { method: 'POST' })
}

export type ReportTargetType = 'problem' | 'solution' | 'comment' | 'user'
export type ReportReason = 'spam' | 'abuse' | 'misinformation' | 'off_topic' | 'other'

export function createReport(payload: {
  target_type: ReportTargetType
  target_id: string
  reason: ReportReason
  details?: string
}): Promise<{ report: { id: string; status: string } }> {
  return request('/api/reports', { method: 'POST', body: payload })
}

export function fetchMyReports() {
  return request<{ items: { id: string; targetType: string; targetId: string; reason: string; status: string; createdAt: string }[] }>(
    '/api/reports/mine',
  )
}

export interface BookmarkedProblem {
  id: string
  title: string
  status: string
  createdAt: string
  categoryName: string | null
  authorUsername: string
  authorDisplayName: string
  bookmarkedAt: string
}

export interface BookmarkedSolution {
  id: string
  title: string | null
  status: string
  problemId: string
  problemTitle: string
  bookmarkedAt: string
}

export function fetchProblemBookmarks(page = 1, limit = 20) {
  return request<{
    items: BookmarkedProblem[]
    pagination: { page: number; limit: number; total: number; totalPages: number }
  }>('/api/bookmarks/problems', { query: { page, limit } })
}

export function toggleProblemBookmark(id: string): Promise<{ bookmarked: boolean; count: number }> {
  return request(`/api/bookmarks/problems/${id}`, { method: 'POST' })
}

export function fetchSolutionBookmarks(page = 1, limit = 20) {
  return request<{
    items: BookmarkedSolution[]
    pagination: { page: number; limit: number; total: number; totalPages: number }
  }>('/api/bookmarks/solutions', { query: { page, limit } })
}

export function toggleSolutionBookmark(id: string): Promise<{ bookmarked: boolean }> {
  return request(`/api/bookmarks/solutions/${id}`, { method: 'POST' })
}
