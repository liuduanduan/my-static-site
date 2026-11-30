import { z } from 'zod'
import { problemLanguages } from './problems'

export const solutionSorts = ['latest', 'votes'] as const
export const verificationResults = ['passed', 'failed', 'partial'] as const
export const verificationPlatformStatuses = ['submitted', 'confirmed', 'rejected'] as const

const forbiddenControls = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u

const titleSchema = z.string().max(200).superRefine((value, ctx) => {
  if (value.trim().length < 5) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Title must contain at least 5 characters' })
  }
  if (forbiddenControls.test(value)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Title contains invalid control characters' })
  }
})

const bodySchema = z.string().max(20_000).superRefine((value, ctx) => {
  if (value.trim().length < 10) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Body must contain at least 10 characters' })
  }
  if (forbiddenControls.test(value)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Body contains invalid control characters' })
  }
})

const stepsSchema = z.array(z.string().trim().min(1).max(2_000)).max(20)

export const createSolutionSchema = z.object({
  title: titleSchema,
  content: bodySchema,
  steps: stepsSchema.default([]),
  language: z.enum(problemLanguages),
}).strict()

export const updateSolutionSchema = z.object({
  title: titleSchema.optional(),
  content: bodySchema.optional(),
  steps: stepsSchema.optional(),
  language: z.enum(problemLanguages).optional(),
  expected_updated_at: z.string().datetime({ offset: true }),
}).strict().refine((input) => [
  input.title, input.content, input.steps, input.language,
].some((value) => value !== undefined), { message: 'At least one editable field is required' })

export const solutionListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  sort: z.enum(solutionSorts).default('latest'),
}).strict()

export const commentCreateSchema = z.object({
  content: z.string().max(10_000).superRefine((value, ctx) => {
    if (value.trim().length < 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Comment cannot be empty' })
    }
    if (forbiddenControls.test(value)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Comment contains invalid control characters' })
    }
  }),
  language: z.enum(problemLanguages),
  parent_id: z.string().uuid().optional(),
}).strict()

export const commentUpdateSchema = z.object({
  content: commentCreateSchema.shape.content,
}).strict()

export const voteSchema = z.object({
  value: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
}).strict()

const evidenceUrlSchema = z.string().trim().max(500).superRefine((value, ctx) => {
  if (!value) return
  // 允许平台内上传文件（/api/uploads/<uuid>/file）或外部 http(s) 链接。
  if (/^\/api\/uploads\/[0-9a-f-]{36}\/file$/.test(value)) return
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Evidence URL must use http or https' })
    }
  } catch {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Evidence URL is invalid' })
  }
})

export const verificationCreateSchema = z.object({
  result: z.enum(verificationResults),
  notes: z.string().trim().min(10).max(5_000),
  process: z.string().trim().max(5_000).optional(),
  environment: z.string().trim().max(1_000).optional(),
  evidence_url: evidenceUrlSchema.optional(),
}).strict()

export const verificationReviewSchema = z.object({
  action: z.enum(['confirm', 'reject']),
  reason: z.string().trim().max(1_000).optional(),
}).strict()

export type CreateSolutionInput = z.infer<typeof createSolutionSchema>
export type UpdateSolutionInput = z.infer<typeof updateSolutionSchema>
export type SolutionListQuery = z.infer<typeof solutionListQuerySchema>
export type CommentCreateInput = z.infer<typeof commentCreateSchema>
export type CommentUpdateInput = z.infer<typeof commentUpdateSchema>
export type VoteInput = z.infer<typeof voteSchema>
export type VerificationCreateInput = z.infer<typeof verificationCreateSchema>
export type VerificationReviewInput = z.infer<typeof verificationReviewSchema>
export type VerificationResult = (typeof verificationResults)[number]
export type VerificationPlatformStatus = (typeof verificationPlatformStatuses)[number]
