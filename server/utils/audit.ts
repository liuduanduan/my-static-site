import type { Database } from '../db'
import { auditLogs } from '../db/schema'

/** 写入不可变审计日志；detail 只允许非敏感业务信息。 */
export async function audit(
  db: Database,
  actorId: string | null,
  action: string,
  targetType: string | null,
  targetId: string | null,
  detail: Record<string, unknown> = {},
) {
  await db.insert(auditLogs).values({
    id: crypto.randomUUID(),
    actorId,
    action,
    targetType,
    targetId,
    detail: JSON.stringify(detail),
    createdAt: new Date().toISOString(),
  })
}
