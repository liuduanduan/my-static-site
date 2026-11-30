import { z } from 'zod'
import { problemLanguages } from './problems'

export const aiAnalyzeSchema = z.object({
  title: z.string().trim().max(300).optional(),
  content: z.string().trim().min(10).max(10_000),
  language: z.enum(problemLanguages),
  mode: z.enum(['improve', 'analyze']).default('improve'),
}).strict()

export const aiSimilarQuerySchema = z.object({
  q: z.string().trim().min(2).max(200),
  limit: z.coerce.number().int().min(1).max(10).default(5),
}).strict()

export const aiProblemSchema = z.object({
  problem_id: z.string().uuid(),
}).strict()

export const aiSolutionAssistSchema = z.object({
  solution_id: z.string().uuid(),
  action: z.enum(['summary', 'risks', 'steps']).default('summary'),
}).strict()

export const aiTranslateSchema = z.object({
  target_type: z.enum(['problem', 'solution', 'comment']),
  target_id: z.string().uuid(),
  field: z.enum(['title', 'body']).default('body'),
  target_locale: z.enum(problemLanguages),
}).strict()

export type AiAnalyzeInput = z.infer<typeof aiAnalyzeSchema>
export type AiSimilarQuery = z.infer<typeof aiSimilarQuerySchema>
export type AiSolutionAssistInput = z.infer<typeof aiSolutionAssistSchema>
export type AiTranslateInput = z.infer<typeof aiTranslateSchema>
