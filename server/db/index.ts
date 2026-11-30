import { drizzle } from 'drizzle-orm/d1'
import * as schema from './schema'
import type { Env } from '../types/env'

/**
 * 从 Workers 环境创建 Drizzle 实例。
 * 用法：const db = createDb(c.env); await db.select().from(schema.users)...
 */
export function createDb(env: Pick<Env, 'DB'>) {
  return drizzle(env.DB, { schema })
}

export { schema }
export type Database = ReturnType<typeof createDb>
