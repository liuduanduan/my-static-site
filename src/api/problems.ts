import { request } from './client'

export type ProblemStatus = 'open' | 'in_progress' | 'solved' | 'unresolved'
export type ProblemSort = 'latest' | 'popular'
export type ProblemLanguage = 'zh-CN' | 'en' | 'ja' | 'ko' | 'vi' | 'es'

export interface ProblemAuthor {
  id: string
  username: string
  displayName: string
  avatarUrl: string | null
}

export interface ProblemTag {
  id: string
  slug: string
  name: string
}

export interface ProblemCategory {
  id: string
  slug: string
  name: string
  nameTranslations: Record<string, string>
}

export interface ProblemStats {
  solutions: number
  comments: number
  votes: number
  bookmarks: number
}

export interface Problem {
  id: string
  title: string
  content: string
  originalLanguage: ProblemLanguage
  imageUrl: string | null
  status: ProblemStatus
  viewsCount: number
  acceptedSolutionId: string | null
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
  author: ProblemAuthor
  category: ProblemCategory | null
  tags: ProblemTag[]
  stats: ProblemStats
  canManage: boolean
  isAuthor: boolean
  viewerBookmarked: boolean
}

export interface ProblemListResponse {
  items: Problem[]
  pagination: { page: number; limit: number; total: number; totalPages: number }
}

export interface ProblemListParams {
  page?: number
  limit?: number
  q?: string
  category_id?: string
  tag?: string
  status?: ProblemStatus | ''
  sort?: ProblemSort
}

export interface ProblemMetadata {
  categories: ProblemCategory[]
  tags: ProblemTag[]
}

export interface CreateProblemPayload {
  title: string
  content: string
  category_id: string
  tags: string[]
  language: ProblemLanguage
  image_url?: string
}

export interface UpdateProblemPayload {
  title?: string
  content?: string
  category_id?: string
  tags?: string[]
  language?: ProblemLanguage
  image_url?: string
  status?: ProblemStatus
  expected_updated_at: string
}

export interface ProblemComment {
  id: string
  problemId: string
  solutionId: string | null
  parentId: string | null
  body: string
  createdAt: string
  updatedAt: string
  author: ProblemAuthor
  canManage: boolean
}

export function fetchProblems(params: ProblemListParams): Promise<ProblemListResponse> {
  return request<ProblemListResponse>('/api/problems', {
    query: params as Record<string, string | number | boolean | null | undefined>,
  })
}

export function fetchMyProblems(params: ProblemListParams): Promise<ProblemListResponse> {
  return request<ProblemListResponse>('/api/problems/mine', {
    query: params as Record<string, string | number | boolean | null | undefined>,
  })
}

export function fetchProblemMetadata(): Promise<ProblemMetadata> {
  return request<ProblemMetadata>('/api/problems/meta')
}

export function fetchProblem(id: string): Promise<{ problem: Problem }> {
  return request<{ problem: Problem }>(`/api/problems/${id}`)
}

export function createProblem(payload: CreateProblemPayload): Promise<{ problem: Problem }> {
  return request<{ problem: Problem }>('/api/problems', { method: 'POST', body: payload })
}

export function updateProblem(id: string, payload: UpdateProblemPayload): Promise<{ problem: Problem }> {
  return request<{ problem: Problem }>(`/api/problems/${id}`, { method: 'PATCH', body: payload })
}

export function removeProblem(id: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/problems/${id}`, { method: 'DELETE' })
}

export function fetchProblemComments(id: string): Promise<{ items: ProblemComment[] }> {
  return request(`/api/problems/${id}/comments`)
}

export function createProblemComment(
  id: string,
  payload: { content: string; language: ProblemLanguage; parent_id?: string },
): Promise<{ comment: ProblemComment }> {
  return request(`/api/problems/${id}/comments`, { method: 'POST', body: payload })
}
