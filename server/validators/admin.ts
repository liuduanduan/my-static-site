import { z } from 'zod'
import { problemLanguages } from './problems'

export const adminUserQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  q: z.string().trim().max(100).optional(),
  role: z.enum(['user', 'moderator', 'admin']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
}).strict()

export const adminUserStatusSchema = z.object({
  status: z.enum(['active', 'suspended']),
  reason: z.string().trim().max(500).optional(),
}).strict()

export const adminContentQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  type: z.enum(['problem', 'solution', 'comment']).default('problem'),
  q: z.string().trim().max(100).optional(),
  state: z.enum(['visible', 'hidden']).default('visible'),
}).strict()

export const adminModerationSchema = z.object({
  action: z.enum(['hide', 'restore']),
  reason: z.string().trim().min(5).max(1_000),
}).strict()

const translationsSchema = z.record(z.string().max(120)).refine(
  (value) => Object.keys(value).every((key) => (problemLanguages as readonly string[]).includes(key)),
  { message: 'Unsupported locale in translations' },
)

export const categoryCreateSchema = z.object({
  slug: z.string().trim().min(2).max(60).regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, numbers or hyphen'),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional(),
  name_translations: translationsSchema.optional(),
  sort_order: z.number().int().min(0).max(10_000).optional(),
  is_active: z.boolean().optional(),
}).strict()

export const categoryUpdateSchema = categoryCreateSchema.partial().strict().refine(
  (input) => Object.values(input).some((value) => value !== undefined),
  { message: 'At least one field is required' },
)

export const tagCreateSchema = z.object({
  slug: z.string().trim().min(2).max(60).regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, numbers or hyphen'),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional(),
}).strict()

export const tagMergeSchema = z.object({
  source_id: z.string().uuid(),
  target_id: z.string().uuid(),
}).strict().refine((input) => input.source_id !== input.target_id, {
  message: 'Source and target tags must differ',
})

export const deletionProcessSchema = z.object({
  note: z.string().trim().max(500).optional(),
}).strict()

export const adminDeletionQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(['pending', 'cancelled', 'completed']).default('pending'),
}).strict()

export type AdminUserQuery = z.infer<typeof adminUserQuerySchema>
export type AdminUserStatusInput = z.infer<typeof adminUserStatusSchema>
export type AdminContentQuery = z.infer<typeof adminContentQuerySchema>
export type AdminModerationInput = z.infer<typeof adminModerationSchema>
export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>
export type TagCreateInput = z.infer<typeof tagCreateSchema>
export type TagMergeInput = z.infer<typeof tagMergeSchema>
export type DeletionProcessInput = z.infer<typeof deletionProcessSchema>
