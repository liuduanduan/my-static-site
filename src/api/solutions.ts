import { request } from './client'
import type { ProblemLanguage, ProblemStatus } from './problems'

export type SolutionStatus = 'proposed' | 'testing' | 'verified' | 'failed'
export type SolutionSort = 'latest' | 'votes'
export type VerificationResult = 'passed' | 'failed' | 'partial'
export type VerificationPlatformStatus = 'submitted' | 'confirmed' | 'rejected'

export interface SolutionAuthor {
  id: string
  username: string
  displayName: string
  avatarUrl: string | null
}

export interface SolutionStats {
  votes: number
  comments: number
  verifications: {
    total: number
    passed: number
    failed: number
    partial: number
    confirmedPassed: number
  }
}

export interface Solution {
  id: string
  problemId: string
  title: string | null
  body: string
  steps: string[]
  originalLanguage: ProblemLanguage
  status: SolutionStatus
  accepted: boolean
  acceptedAt: string | null
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
  author: SolutionAuthor
  stats: SolutionStats
  viewerVote: number | null
  viewerVerificationId: string | null
  viewerBookmarked: boolean
  canManage: boolean
  canVote: boolean
  canAccept: boolean
  canVerify: boolean
}

export interface SolutionProblemSummary {
  id: string
  title: string
  status: ProblemStatus
  acceptedSolutionId: string | null
  author: SolutionAuthor
}

export interface SolutionListResponse {
  items: Solution[]
  pagination: { page: number; limit: number; total: number; totalPages: number }
}

export interface SolutionListParams {
  page?: number
  limit?: number
  sort?: SolutionSort
}

export interface CreateSolutionPayload {
  title: string
  content: string
  steps: string[]
  language: ProblemLanguage
}

export interface UpdateSolutionPayload {
  title?: string
  content?: string
  steps?: string[]
  language?: ProblemLanguage
  expected_updated_at: string
}

export interface SolutionComment {
  id: string
  solutionId: string | null
  problemId: string
  parentId: string | null
  body: string
  createdAt: string
  updatedAt: string
  author: SolutionAuthor
  canManage: boolean
}

export interface VerificationRecord {
  id: string
  solutionId: string
  result: VerificationResult
  notes: string | null
  process: string | null
  environment: string | null
  evidenceUrl: string | null
  platformStatus: VerificationPlatformStatus
  reviewedAt: string | null
  createdAt: string
  verifier: SolutionAuthor
  canReview: boolean
}

export interface CreateVerificationPayload {
  result: VerificationResult
  notes: string
  process?: string
  environment?: string
  evidence_url?: string
}

export function fetchProblemSolutions(
  problemId: string,
  params: SolutionListParams,
): Promise<SolutionListResponse> {
  return request<SolutionListResponse>(`/api/problems/${problemId}/solutions`, {
    query: params as Record<string, string | number | null | undefined>,
  })
}

export function fetchSolution(id: string): Promise<{ solution: Solution; problem: SolutionProblemSummary }> {
  return request(`/api/solutions/${id}`)
}

export function createSolution(
  problemId: string,
  payload: CreateSolutionPayload,
): Promise<{ solution: Solution }> {
  return request(`/api/problems/${problemId}/solutions`, { method: 'POST', body: payload })
}

export function updateSolution(
  id: string,
  payload: UpdateSolutionPayload,
): Promise<{ solution: Solution }> {
  return request(`/api/solutions/${id}`, { method: 'PATCH', body: payload })
}

export function removeSolution(id: string): Promise<{ ok: boolean }> {
  return request(`/api/solutions/${id}`, { method: 'DELETE' })
}

export function acceptSolution(id: string): Promise<{ solution: Solution }> {
  return request(`/api/solutions/${id}/accept`, { method: 'POST' })
}

export function voteSolution(id: string, value: 1 | -1 | 0): Promise<{ score: number; myVote: number | null }> {
  return request(`/api/solutions/${id}/vote`, { method: 'POST', body: { value } })
}

export function fetchSolutionComments(id: string): Promise<{ items: SolutionComment[] }> {
  return request(`/api/solutions/${id}/comments`)
}

export function createSolutionComment(
  id: string,
  payload: { content: string; language: ProblemLanguage; parent_id?: string },
): Promise<{ comment: SolutionComment }> {
  return request(`/api/solutions/${id}/comments`, { method: 'POST', body: payload })
}

export function updateComment(
  commentId: string,
  payload: { content: string },
): Promise<{ comment: SolutionComment }> {
  return request(`/api/comments/${commentId}`, { method: 'PATCH', body: payload })
}

export function removeComment(commentId: string): Promise<{ ok: boolean }> {
  return request(`/api/comments/${commentId}`, { method: 'DELETE' })
}

export function fetchVerifications(id: string): Promise<{ items: VerificationRecord[] }> {
  return request(`/api/solutions/${id}/verifications`)
}

export function createVerification(
  id: string,
  payload: CreateVerificationPayload,
): Promise<{ verification: VerificationRecord }> {
  return request(`/api/solutions/${id}/verifications`, { method: 'POST', body: payload })
}

export function reviewVerification(
  id: string,
  action: 'confirm' | 'reject',
  reason?: string,
): Promise<{ verification: VerificationRecord }> {
  return request(`/api/verifications/${id}/review`, {
    method: 'POST',
    body: reason ? { action, reason } : { action },
  })
}
