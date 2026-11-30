import { request } from './client'
import type { ProblemLanguage } from './problems'

export interface AiStatus {
  configured: boolean
  provider: string | null
  model: string | null
  features: string[]
  message: string
}

export interface AiAnalyzeResult {
  aiGenerated: true
  feature: 'analyze'
  mode: 'improve' | 'analyze'
  content: string
  model: string
  disclaimer: string
}

export interface SimilarProblem {
  id: string
  title: string
  status: string
  createdAt: string
  solutionCount: number
  authorUsername: string
  authorDisplayName: string
}

export function fetchAiStatus(): Promise<AiStatus> {
  return request('/api/ai/status')
}

export function analyzeProblem(payload: {
  title?: string
  content: string
  language: ProblemLanguage
  mode: 'improve' | 'analyze'
}): Promise<AiAnalyzeResult> {
  return request('/api/ai/analyze', { method: 'POST', body: payload })
}

export function fetchSimilarProblems(q: string, limit = 5): Promise<{
  items: SimilarProblem[]
  source: 'database'
  aiGenerated: false
}> {
  return request('/api/ai/similar', { query: { q, limit } })
}

export function summarizeSolutions(problemId: string): Promise<{
  aiGenerated: boolean
  summary: string | null
  solutionCount: number
  message?: string
  disclaimer?: string
}> {
  return request('/api/ai/summarize-solutions', { method: 'POST', body: { problem_id: problemId } })
}

export function assistSolution(
  solutionId: string,
  action: 'summary' | 'risks' | 'steps',
): Promise<{ aiGenerated: true; action: string; content: string; disclaimer: string }> {
  return request('/api/ai/assist-solution', {
    method: 'POST',
    body: { solution_id: solutionId, action },
  })
}

export function translateContent(payload: {
  target_type: 'problem' | 'solution' | 'comment'
  target_id: string
  field: 'title' | 'body'
  target_locale: ProblemLanguage
}): Promise<{
  aiGenerated: true
  machine: true
  targetLocale: string
  sourceLocale: string
  field: string
  original: string
  translation: string
  disclaimer: string
}> {
  return request('/api/ai/translate', { method: 'POST', body: payload })
}
