/**
 * AI INSIGHT 1.0 — Site Config Service
 *
 * 键值对配置；schema 就绪后启用读写。
 */

import { eq } from 'drizzle-orm'
import { createDb } from '../../db'
import { insightSiteConfig } from '../../db/schema'
import { audit } from '../../utils/audit'
import type { Env } from '../../types/env'
import type { User } from '../../db/schema'

// AI INSIGHT 1.0 默认配置（首次部署 seed）
const DEFAULT_CONFIGS: Array<{ configKey: string; configValue: string; configType: string }> = [
  { configKey: 'site_name', configValue: 'AI INSIGHT', configType: 'string' },
  { configKey: 'site_tagline', configValue: 'AI 研究前沿 | 深度洞察', configType: 'string' },
  { configKey: 'default_lang', configValue: 'zh-CN', configType: 'string' },
  { configKey: 'articles_per_page', configValue: '20', configType: 'number' },
  { configKey: 'allow_comments', configValue: 'true', configType: 'boolean' },
  { configKey: 'enable_ai_summary', configValue: 'true', configType: 'boolean' },
  { configKey: 'enable_discovery', configValue: 'true', configType: 'boolean' },
  { configKey: 'featured_count', configValue: '5', configType: 'number' },
  { configKey: 'breaking_enabled', configValue: 'true', configType: 'boolean' },
  { configKey: 'rss_enabled', configValue: 'true', configType: 'boolean' },
]

function castValue(value: string, type: string): unknown {
  switch (type) {
    case 'number': return Number(value)
    case 'boolean': return value === 'true'
    case 'json':
      try { return JSON.parse(value) } catch { return value }
    default: return value
  }
}

export async function getConfig<T = unknown>(
  env: Env,
  key: string,
  defaultValue?: T,
): Promise<T | undefined> {
  const db = createDb(env)

  // 先查 DB
  const rows = await db
    .select()
    .from(insightSiteConfig)
    .where(eq(insightSiteConfig.configKey, key))
    .limit(1)

  if (rows.length > 0) {
    return castValue(rows[0].configValue, rows[0].configType) as T
  }

  // 查默认配置
  const def = DEFAULT_CONFIGS.find((c) => c.configKey === key)
  if (!def) return defaultValue

  return castValue(def.configValue, def.configType) as T
}

export async function setConfig(
  env: Env,
  key: string,
  value: string,
  type: string,
  actor?: User | null,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  // 先查是否存在
  const existing = await db
    .select()
    .from(insightSiteConfig)
    .where(eq(insightSiteConfig.configKey, key))
    .limit(1)

  if (existing.length > 0) {
    await db
      .update(insightSiteConfig)
      .set({
        configValue: value,
        configType: type,
        updatedBy: actor?.id ?? null,
        updatedAt: now,
      })
      .where(eq(insightSiteConfig.configKey, key))
  } else {
    await db
      .insert(insightSiteConfig)
      .values({
        configKey: key,
        configValue: value,
        configType: type,
        updatedBy: actor?.id ?? null,
        updatedAt: now,
      })
  }

  await audit(db, actor?.id ?? null, 'insight.config_updated', 'insight_site_config', key, {
    configType: type,
  })

  // 返回更新后的完整配置
  const all = await getAllConfig(env)
  return all.find((c) => c.configKey === key)!
}

export async function getAllConfig(env: Env) {
  const db = createDb(env)

  // 从 DB 读取
  const dbRows = await db.select().from(insightSiteConfig)

  // 合并默认值（DB 中没有的用默认值）
  const result: Array<{ configKey: string; configValue: string; configType: string; updatedAt: string; updatedBy: string | null }> = []

  const dbKeys = new Set(dbRows.map((r) => r.configKey))
  for (const def of DEFAULT_CONFIGS) {
    if (!dbKeys.has(def.configKey)) {
      result.push({
        configKey: def.configKey,
        configValue: def.configValue,
        configType: def.configType,
        updatedAt: new Date().toISOString(),
        updatedBy: null,
      })
    }
  }

  // 添加 DB 中的所有行
  for (const row of dbRows) {
    result.push({
      configKey: row.configKey,
      configValue: row.configValue,
      configType: row.configType,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
    })
  }

  return result
}

export async function seedDefaultConfig(env: Env): Promise<{ inserted: number }> {
  const db = createDb(env)
  const now = new Date().toISOString()
  let inserted = 0

  for (const def of DEFAULT_CONFIGS) {
    try {
      await db
        .insert(insightSiteConfig)
        .values({
          configKey: def.configKey,
          configValue: def.configValue,
          configType: def.configType,
          updatedBy: null,
          updatedAt: now,
        })
      inserted++
    } catch {
      // 已存在则跳过
    }
  }

  return { inserted }
}
