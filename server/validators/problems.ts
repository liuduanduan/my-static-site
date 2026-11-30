import { z } from 'zod'

export const problemLanguages = ['zh-CN', 'en', 'ja', 'ko', 'vi', 'es'] as const
export const problemStatuses = ['open', 'in_progress', 'solved', 'unresolved'] as const

const titleSchema = z.string().max(300).superRefine((value, ctx) => {
  const length = value.trim().length
  if (length < 5) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Title must contain at least 5 characters' })
  if (/\p{Cc}/u.test(value)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Title cannot contain control characters' })
})

const contentSchema = z.string().max(20_000).superRefine((value, ctx) => {
  if (value.trim().length < 10) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Content must contain at least 10 characters' })
  }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(value)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Content contains invalid control characters' })
  }
})

const categoryIdSchema = z.string().trim().min(1).max(100)
const tagsSchema = z.array(z.string().trim().min(1).max(100)).max(5)
  .refine((items) => new Set(items).size === items.length, 'Tags must be unique')

const imageUrlSchema = z.string().trim().max(500).superRefine((value, ctx) => {
  if (!value) return
  if (!value.startsWith('/api/uploads/') && !/^https?:\/\//.test(value)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Image URL must be an uploaded image or http(s) URL' })
  }
})

export const createProblemSchema = z.object({
  title: titleSchema,
  content: contentSchema,
  category_id: categoryIdSchema,
  tags: tagsSchema.default([]),
  language: z.enum(problemLanguages),
  image_url: imageUrlSchema.optional(),
}).strict()

export const updateProblemSchema = z.object({
  title: titleSchema.optional(),
  content: contentSchema.optional(),
  category_id: categoryIdSchema.optional(),
  tags: tagsSchema.optional(),
  language: z.enum(problemLanguages).optional(),
  image_url: imageUrlSchema.optional(),
  status: z.enum(problemStatuses).optional(),
  expected_updated_at: z.string().datetime({ offset: true }),
}).strict().refine((input) => [
  input.title, input.content, input.category_id, input.tags, input.language,
  input.image_url, input.status,
].some((value) => value !== undefined), { message: 'At least one editable field is required' })

export const problemListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  q: z.string().trim().max(100).optional(),
  category_id: categoryIdSchema.optional(),
  tag: z.string().trim().min(1).max(100).optional(),
  status: z.enum(problemStatuses).optional(),
  sort: z.enum(['latest', 'popular']).default('latest'),
}).strict()

export type CreateProblemInput = z.infer<typeof createProblemSchema>
export type UpdateProblemInput = z.infer<typeof updateProblemSchema>
export type ProblemListQuery = z.infer<typeof problemListQuerySchema>
export type ProblemStatus = (typeof problemStatuses)[number]
