import { z } from 'zod'
import { passwordSchema, usernameSchema } from './auth'
import { problemLanguages } from './problems'

const visibilitySchema = z.object({
  bio: z.boolean().optional(),
  location: z.boolean().optional(),
  contributions: z.boolean().optional(),
  problems: z.boolean().optional(),
  solutions: z.boolean().optional(),
}).strict()

export const profileUpdateSchema = z.object({
  username: usernameSchema.optional(),
  display_name: z.string().trim().min(1).max(80).optional(),
  bio: z.string().trim().max(500).optional(),
  location: z.string().trim().max(80).optional(),
  locale: z.enum(problemLanguages).optional(),
  avatar_url: z.string().trim().max(500).optional(),
  visibility: visibilitySchema.optional(),
}).strict().refine((input) => Object.values(input).some((value) => value !== undefined), {
  message: 'At least one profile field is required',
})

export const passwordChangeSchema = z.object({
  current_password: z.string().min(1).max(128),
  new_password: passwordSchema,
}).strict()

export const accountDeletionSchema = z.object({
  password: z.string().min(1).max(128),
  reason: z.string().trim().max(500).optional(),
  turnstileToken: z.string().max(2048).optional(),
}).strict()

export const profileListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict()

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>
export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>
export type AccountDeletionInput = z.infer<typeof accountDeletionSchema>
