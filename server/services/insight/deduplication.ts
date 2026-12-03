/**
 * AI INSIGHT 1.0 — Deduplication Utilities
 *
 * 核心思路：title hash + url hash 组合 dedupe hash；
 * 同时提供 title 相似度 (>80%) 的近似去重。
 */

import { and, eq, gte, sql } from 'drizzle-orm'
import { createDb } from '../../db'
import { insightDiscoveryItems } from '../../db/schema'
import type { Env } from '../../types/env'

/**
 * Worker runtime 原生 sha256。
 */
async function sha256(input: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(input)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

// ============ Hash 生成 ============

/**
 * title 规范化 → 哈希
 *   lower → strip punct → collapse spaces → 截断 80 字 → sha256
 */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '') // 去掉标点
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}

export async function computeTitleHash(title: string): Promise<string> {
  const normalized = normalizeTitle(title)
  const full = await sha256(normalized)
  return full.slice(0, 32)
}

/**
 * URL 规范化 → 哈希
 *   lower host → 去掉 #hash → 排序 query → sha256
 */
export function normalizeUrl(url: string): string {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return url.toLowerCase()
  }
  u.hostname = u.hostname.toLowerCase()
  u.hash = ''
  // 排序 query params
  const params = Array.from(u.searchParams.entries()).sort(([a], [b]) => a.localeCompare(b))
  u.search = params.length > 0
    ? `?${params.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`
    : ''
  // 2026-12-03 修正：去掉整体 .toLowerCase()
  // URL hostname 本身不区分大小写，但 path 和 query 可能区分
  // 整串转小写会把 /API/docs 和 /api/docs 误判为同一文章
  return u.toString()
}

export async function computeUrlHash(url: string): Promise<string> {
  const normalized = normalizeUrl(url)
  const full = await sha256(normalized)
  return full.slice(0, 32)
}

export async function computeDedupeHash(title: string, url: string): Promise<string> {
  const titleHash = await computeTitleHash(title)
  const urlHash = await computeUrlHash(url)
  const combined = `${titleHash}|${urlHash}`
  const full = await sha256(combined)
  return full.slice(0, 32)
}

// ============ 去重查询 ============

export async function findExistingItem(env: Env, hash: string): Promise<boolean> {
  const db = createDb(env)
  const rows = await db
    .select({ id: insightDiscoveryItems.id })
    .from(insightDiscoveryItems)
    .where(eq(insightDiscoveryItems.hash, hash))
    .limit(1)
  return rows.length > 0
}

export async function markAsDuplicate(
  env: Env,
  itemId: string,
  primaryId: string,
  _actorId: string,
): Promise<void> {
  const db = createDb(env)
  await db
    .update(insightDiscoveryItems)
    .set({
      discoveryStatus: 'duplicated',
      deduplicatedBy: primaryId,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(insightDiscoveryItems.id, itemId))
}

/**
 * 简单 title 相似度：Levenshtein ratio。
 * ratio = 1 - levenshtein(a, b) / max(len(a), len(b))
 * 大于 0.80 视为近似重复。
 */
export function levenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0))
  for (let i = 0; i <= m; i++) dp[i][0] = i
  for (let j = 0; j <= n; j++) dp[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) dp[i][j] = dp[i - 1][j - 1]
      else dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])
    }
  }
  return dp[m][n]
}

export function calcTitleSimilarity(a: string, b: string): number {
  const na = normalizeTitle(a)
  const nb = normalizeTitle(b)
  if (na === nb) return 1.0
  const dist = levenshtein(na, nb)
  return 1 - dist / Math.max(na.length, nb.length)
}

export async function findNearDuplicates(
  env: Env,
  title: string,
  url: string,
  threshold = 0.8,
): Promise<Array<{ id: string }>> {
  const db = createDb(env)

  // 先按 URL 精确匹配
  const urlMatch = await db
    .select({ id: insightDiscoveryItems.id })
    .from(insightDiscoveryItems)
    .where(eq(insightDiscoveryItems.externalUrl, url))
    .limit(1)

  if (urlMatch.length > 0) return urlMatch

  // 再按 hash 匹配
  const dedupeHash = await computeDedupeHash(title, url)
  const hashMatch = await db
    .select({ id: insightDiscoveryItems.id })
    .from(insightDiscoveryItems)
    .where(eq(insightDiscoveryItems.hash, dedupeHash))
    .limit(1)

  if (hashMatch.length > 0) return hashMatch

  // 近似匹配：拉取最近 7 天的候选，内存计算相似度
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const candidates = await db
    .select({ id: insightDiscoveryItems.id, title: insightDiscoveryItems.externalTitle })
    .from(insightDiscoveryItems)
    .where(and(gte(insightDiscoveryItems.collectedAt, sevenDaysAgo), sql`${insightDiscoveryItems.discoveryStatus} != 'duplicated'`))
    .limit(100)

  const results: Array<{ id: string }> = []
  for (const c of candidates) {
    if (!c.title) continue
    const sim = calcTitleSimilarity(title, c.title)
    if (sim >= threshold) {
      results.push({ id: c.id })
      break // 只返回第一个匹配
    }
  }

  return results
}
