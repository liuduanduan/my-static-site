import { z } from 'zod'

export const reportTargetTypes = ['problem', 'solution', 'comment', 'user'] as const
export const reportReasons = ['spam', 'abuse', 'misinformation', 'off_topic', 'other'] as const
export const reportStatuses = ['pending', 'resolved', 'dismissed'] as const

export const reportCreateSchema = z.object({
  target_type: z.enum(reportTargetTypes),
  target_id: z.string().uuid(),
  reason: z.enum(reportReasons),
  details: z.string().trim().max(2_000).optional(),
}).strict()

export const reportResolveSchema = z.object({
  action: z.enum(['resolve', 'dismiss']),
  note: z.string().trim().max(1_000).optional(),
}).strict()

export const reportListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(reportStatuses).optional(),
  target_type: z.enum(reportTargetTypes).optional(),
}).strict()

export const notificationListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  unread: z.enum(['true', 'false']).optional(),
}).strict()

export const leaderboardQuerySchema = z.object({
  period: z.enum(['all', '30d']).default('all'),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict()

export const bookmarkListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict()

export type ReportCreateInput = z.infer<typeof reportCreateSchema>
export type ReportResolveInput = z.infer<typeof reportResolveSchema>
export type ReportListQuery = z.infer<typeof reportListQuerySchema>
export type NotificationListQuery = z.infer<typeof notificationListQuerySchema>
export type LeaderboardQuery = z.infer<typeof leaderboardQuerySchema>
export type BookmarkListQuery = z.infer<typeof bookmarkListQuerySchema>
