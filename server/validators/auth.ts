import { z } from 'zod'

export const usernameSchema = z.string().trim().regex(
  /^[A-Za-z0-9_]{3,32}$/,
  'Username must be 3-32 characters using letters, numbers or underscore',
)
export const emailSchema = z.string().trim().max(254).email().transform((v) => v.toLowerCase())
export const passwordSchema = z.string().min(12).max(128)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number')

export const registerSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
  displayName: z.string().trim().min(1).max(80).optional(),
  turnstileToken: z.string().max(2048).optional(),
}).strict()

export const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128),
  turnstileToken: z.string().max(2048).optional(),
}).strict()

export const emailOnlySchema = z.object({
  email: emailSchema,
  turnstileToken: z.string().max(2048).optional(),
}).strict()

export const verifyEmailSchema = z.object({ token: z.string().length(64) }).strict()
export const resetPasswordSchema = z.object({
  token: z.string().length(64),
  password: passwordSchema,
}).strict()
export const changeRoleSchema = z.object({ role: z.enum(['user', 'moderator', 'admin']) }).strict()

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>
export type EmailOnlyInput = z.infer<typeof emailOnlySchema>
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>
export type ChangeRoleInput = z.infer<typeof changeRoleSchema>
