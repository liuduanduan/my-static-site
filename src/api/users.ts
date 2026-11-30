import { request } from './client'
import type { ProblemStatus } from './problems'
import type { SolutionStatus } from './solutions'

export type UserRole = 'user' | 'moderator' | 'admin'
export type AccountStatus = 'active' | 'suspended'
export type ProfileLocale = 'zh-CN' | 'en' | 'ja' | 'ko' | 'vi' | 'es'

export interface ProfileVisibility {
  bio: boolean
  location: boolean
  contributions: boolean
  problems: boolean
  solutions: boolean
}

export interface ProfileProblem {
  id: string
  title: string
  status: ProblemStatus
  createdAt: string
  categoryName: string | null
}

export interface ProfileSolution {
  id: string
  title: string | null
  body: string
  status: SolutionStatus
  acceptedAt: string | null
  createdAt: string
  problemId: string
  problemTitle: string
}

export interface ContributionSummary {
  total: number
  counts: Record<string, number>
  reputation: number
  level: string
  levelIndex: number
  nextLevel: string | null
  nextThreshold: number | null
  badges: string[]
}

export interface PublicProfile {
  id: string
  username: string
  displayName: string
  avatarUrl: string | null
  bio: string | null
  location: string | null
  role: UserRole
  status?: AccountStatus
  reputation: number | null
  locale: string
  email?: string
  emailVerified?: boolean
  emailVerifiedAt?: string | null
  createdAt: string
  visibility: ProfileVisibility
  stats: {
    problems: number
    solutions: number
    accepted: number
    verified: number
    verificationsSubmitted: number
  } | null
  level: string | null
  levelIndex: number | null
  badges: string[]
  contributions: ContributionSummary | null
  trend: { date: string; count: number }[]
  problems: ProfileProblem[]
  solutions: ProfileSolution[]
}

export interface ContributionEvent {
  id: string
  eventType: string
  targetType: string
  targetId: string
  points: number
  createdAt: string
  labelKey: string | null
}

export interface LeaderboardEntry {
  rank: number
  user: { id: string; username: string; displayName: string; avatarUrl: string | null }
  total: number
  reputation: number
  level: string
  levelIndex: number
}

export function fetchUserProfile(username: string): Promise<{ profile: PublicProfile; isSelf: boolean }> {
  return request(`/api/users/${encodeURIComponent(username)}`)
}

export function fetchMyProfile(): Promise<{ profile: PublicProfile; isSelf: boolean }> {
  return request('/api/me/profile')
}

export function updateMyProfile(payload: {
  username?: string
  display_name?: string
  bio?: string
  location?: string
  locale?: ProfileLocale
  avatar_url?: string
  visibility?: Partial<ProfileVisibility>
}): Promise<{ user: PublicProfile }> {
  return request('/api/me/profile', { method: 'PATCH', body: payload })
}

export function changeMyPassword(payload: {
  current_password: string
  new_password: string
}): Promise<{ ok: boolean }> {
  return request('/api/me/password', { method: 'POST', body: payload })
}

export interface AccountSecurity {
  email: string
  emailVerifiedAt: string | null
  username: string
  deletionRequest: { id: string; reason: string | null; createdAt: string } | null
}

export function fetchAccountSecurity(): Promise<AccountSecurity> {
  return request('/api/me/security')
}

export function requestAccountDeletion(payload: {
  password: string
  reason?: string
  turnstileToken?: string
}): Promise<{ request: { id: string; status: string; createdAt: string } }> {
  return request('/api/me/deletion-request', { method: 'POST', body: payload })
}

export function cancelAccountDeletion(): Promise<{ ok: boolean }> {
  return request('/api/me/deletion-request', { method: 'DELETE' })
}

export function fetchMyContributions(): Promise<{
  summary: ContributionSummary
  trend: { date: string; count: number }[]
}> {
  return request('/api/me/contributions')
}

export function fetchMyContributionEvents(page = 1, limit = 20): Promise<{
  items: ContributionEvent[]
  pagination: { page: number; limit: number; total: number; totalPages: number }
  pointsEnabled: boolean
}> {
  return request('/api/me/contributions/events', { query: { page, limit } })
}

export function fetchLeaderboard(params: { period?: 'all' | '30d'; limit?: number } = {}): Promise<{
  items: LeaderboardEntry[]
  period: string
  pointsEnabled: boolean
}> {
  return request('/api/contributions/leaderboard', {
    query: { period: params.period, limit: params.limit },
  })
}
