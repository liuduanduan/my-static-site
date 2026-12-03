/**
 * AI INSIGHT 1.0 — Discovery (RSS + API + arXiv)
 *
 * 发现 → 规范化 → computeHash → upsert discovery_items → 去重检查
 */

import { and, desc, eq, inArray, like, or, sql } from 'drizzle-orm'
import { createDb } from '../../db'
import { insightDiscoveryItems } from '../../db/schema'
import { audit } from '../../utils/audit'
import type { Env } from '../../types/env'
import type { User } from '../../db/schema'
import { InsightServiceError } from './articles'
import { computeDedupeHash } from './deduplication'
import { slugifyTitle } from './articles'

// ============ Hash 工具 ============

/**
 * 计算 sha256 哈希（Worker runtime 原生 crypto.subtle）。
 */
async function sha256(input: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(input)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function computeHash(title: string, url: string): Promise<string> {
  const combined = `${title.trim().toLowerCase()}|${url.trim().toLowerCase()}`
  const full = await sha256(combined)
  return full.slice(0, 32)
}

// ============ RSS Fetcher ============

interface RssItem {
  title: string
  summary: string
  url: string
  author: string | null
  published_at: string | null
}

interface ArxivItem {
  title: string
  summary: string
  url: string
  author: string
  published_at: string | null
}

const RSS_TIMEOUT_MS = 30_000

async function fetchWithTimeout(url: string, options?: RequestInit, timeoutMs = RSS_TIMEOUT_MS): Promise<Response> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const resp = await fetch(url, { ...options, signal: ctrl.signal })
    return resp
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 极简 RSS / Atom XML 解析（不引入 xml2js）。
 * 处理 atom:namespace 的 link / entry / updated。
 */
function parseRssXml(xml: string): RssItem[] {
  const items: RssItem[] = []

  // 尝试 Atom 格式
  const entryRegex = /<entry[^>]*>([\s\S]*?)<\/entry>/g
  let match: RegExpExecArray | null
  while ((match = entryRegex.exec(xml))) {
    const block = match[1]
    const title = (block.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? '').trim()
    const summary = (block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/)?.[1]
      ?? block.match(/<content[^>]*>([\s\S]*?)<\/content>/)?.[1] ?? '').trim()
    // Atom link 优先取 rel="alternate"，否则取第一个 href
    let url = ''
    const linkMatches = Array.from(block.matchAll(/<link[^>]*>/g))
    for (const lm of linkMatches) {
      const attr = lm[0]
      if ((/rel=["']alternate["']/.test(attr)) || (/type=["']text\/html["']/.test(attr))) {
        const href = attr.match(/href=["']([^"']+)["']/)?.[1]
        if (href) { url = href; break }
      }
    }
    if (!url && linkMatches[0]) {
      url = linkMatches[0][0].match(/href=["']([^"']+)["']/)?.[1] ?? ''
    }
    const author = ((block.match(/<name>([\s\S]*?)<\/name>/)?.[1]
      ?? block.match(/<author>([\s\S]*?)<\/author>/)?.[1]) ?? '').trim() || null
    const published_at = ((block.match(/<published>([\s\S]*?)<\/published>/)?.[1]
      ?? block.match(/<updated>([\s\S]*?)<\/updated>/)?.[1]) ?? '').trim() || null

    if (title && url) items.push({ title, summary, url, author, published_at })
  }

  // 尝试 RSS 2.0 格式（如果 Atom 没抓到或内容为空）
  if (items.length === 0) {
    const itemRegex = /<item[^>]*>([\s\S]*?)<\/item>/g
    while ((match = itemRegex.exec(xml))) {
      const block = match[1]
      const title = (block.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? '').trim()
      const summary = ((block.match(/<description[^>]*>([\s\S]*?)<\/description>/)?.[1]
        ?? block.match(/<content:encoded[^>]*>([\s\S]*?)<\/content:encoded>/)?.[1]) ?? '').trim()
      const url = (block.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? '').trim()
      const author = ((block.match(/<creator[^>]*>([\s\S]*?)<\/creator>/)?.[1]
        ?? block.match(/<author[^>]*>([\s\S]*?)<\/author>/)?.[1]) ?? '').trim() || null
      const published_at = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? '').trim() || null

      if (title && url) items.push({ title, summary, url, author, published_at })
    }
  }

  // HTML 实体解码
  return items.map((it) => ({
    ...it,
    title: decodeXml(it.title),
    summary: decodeXml(it.summary).replace(/<[^>]+>/g, '').slice(0, 500),
  }))
}

function decodeXml(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCharCode(parseInt(code, 10)))
}

export async function fetchRssFeed(url: string): Promise<RssItem[]> {
  let resp: Response
  try {
    resp = await fetchWithTimeout(url)
  } catch (err: any) {
    throw new InsightServiceError(500, 'RSS_FETCH_TIMEOUT', `RSS fetch timeout: ${err?.message}`)
  }

  if (resp.status === 429) {
    const retryAfter = resp.headers.get('Retry-After')
    throw new InsightServiceError(429, 'RSS_RATE_LIMITED', `Rate limited. Retry-After: ${retryAfter}`)
  }
  if (!resp.ok) {
    throw new InsightServiceError(500, 'RSS_FETCH_FAILED', `RSS fetch failed: HTTP ${resp.status}`)
  }

  const xml = await resp.text()
  return parseRssXml(xml)
}

// ============ arXiv Fetcher ============

export async function fetchArxiv(
  category = 'cs.AI',
  query = '',
  max = 20,
): Promise<ArxivItem[]> {
  const searchQuery = query
    ? `all:${encodeURIComponent(query)} AND cat:${category}`
    : `cat:${category}`
  const url = `http://export.arxiv.org/api/query?search_query=${searchQuery}&max_results=${max}&sortBy=submittedDate&sortOrder=descending`

  let resp: Response
  try {
    resp = await fetchWithTimeout(url)
  } catch (err: any) {
    throw new InsightServiceError(500, 'ARXIV_FETCH_TIMEOUT', `arXiv timeout: ${err?.message}`)
  }

  if (!resp.ok) {
    throw new InsightServiceError(500, 'ARXIV_FETCH_FAILED', `arXiv failed: HTTP ${resp.status}`)
  }

  const xml = await resp.text()
  const entries = parseRssXml(xml) // arXiv 返回 Atom，可复用 RSS 解析器
  return entries.map((e) => ({
    ...e,
    author: e.author ?? '',
  }))
}

// ============ 主流程 ============

export async function discoverFromSource(
  env: Env,
  source: { id: string; parserType: string; sourceUrl: string; config?: string },
  actor?: User | null,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  let rawItems: Array<{ title: string; summary: string; url: string; author?: string | null; published_at?: string | null }> = []

  switch (source.parserType) {
    case 'rss':
    case 'atom': {
      rawItems = await fetchRssFeed(source.sourceUrl)
      break
    }
    case 'arxiv': {
      const cfg = JSON.parse(source.config ?? '{}') as { category?: string; query?: string; max?: number }
      rawItems = await fetchArxiv(cfg.category ?? 'cs.AI', cfg.query ?? '', cfg.max ?? 20)
      break
    }
    case 'api': {
      throw new InsightServiceError(501, 'API_FETCHER_NOT_IMPLEMENTED', 'API fetcher not yet implemented')
    }
    case 'manual': {
      throw new InsightServiceError(501, 'MANUAL_FETCHER_NOT_IMPLEMENTED', 'Manual source not yet implemented')
    }
    default: {
      rawItems = await fetchRssFeed(source.sourceUrl)
    }
  }

  // ===== 【G1+D1 参数上限双重修复】=====
  // 1. 先算所有 hash（纯内存 sha256，零 subrequest）
  const hashes = await Promise.all(rawItems.map(r => computeDedupeHash(r.title, r.url)))
  const hashArr = hashes
  const urlArr = rawItems.map(r => r.url)

  // 2. 分批查重：每批 hashChunk + urlChunk 总和 ≤ 95 绑定参数（D1 单条上限 100）
  //    inArray(hash, N) = N 个参数，inArray(url, M) = M 个参数，where(or(...)) 总参数 = N + M
  //    固定分块 40（40 + 40 = 80 < 95），留余量给可能的其他参数
  const DEDUP_CHUNK = 40
  const existingHashSet = new Set<string>()
  const existingUrlSet = new Set<string>()

  for (let i = 0; i < rawItems.length; i += DEDUP_CHUNK) {
    const hashChunk = Array.from(new Set(hashArr.slice(i, i + DEDUP_CHUNK)))
    const urlChunk = Array.from(new Set(urlArr.slice(i, i + DEDUP_CHUNK)))
    if (hashChunk.length === 0 && urlChunk.length === 0) continue

    const q = db
      .select({ hash: insightDiscoveryItems.hash, externalUrl: insightDiscoveryItems.externalUrl })
      .from(insightDiscoveryItems)

    // 动态构造 where 条件，避免空数组 inArray 报错
    if (hashChunk.length > 0 && urlChunk.length > 0) {
      q.where(or(
        inArray(insightDiscoveryItems.hash, hashChunk),
        inArray(insightDiscoveryItems.externalUrl, urlChunk),
      ))
    } else if (hashChunk.length > 0) {
      q.where(inArray(insightDiscoveryItems.hash, hashChunk))
    } else {
      q.where(inArray(insightDiscoveryItems.externalUrl, urlChunk))
    }

    try {
      const rows = await q
      for (const r of rows) {
        if (r.hash) existingHashSet.add(r.hash)
        if (r.externalUrl) existingUrlSet.add(r.externalUrl)
      }
    } catch (e) {
      console.warn('[Discovery dedup batch error]', source.id, 'chunk', Math.floor(i / DEDUP_CHUNK), e instanceof Error ? e.message : String(e))
      // 单批失败不阻塞其他批次 → 继续，下批数据自然处理
    }
  }

  // ===== 构造 items（纯内存 Set 判重复）=====
  let dupCount = 0
  const items: Array<{
    id: string
    sourceId: string
    externalId: string | null
    externalUrl: string
    externalTitle: string | null
    externalSummary: string | null
    externalAuthor: string | null
    externalPublishedAt: string | null
    collectedAt: string
    hash: string
    discoveryStatus: 'collected' | 'duplicated' | 'queued' | 'drafted' | 'promoted'
    promotedArticleId: string | null
    deduplicatedBy: string | null
    fetchStatus: string | null
    fetchError: string | null
    retryCount: number
  }> = []

  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i]
    const dedupeHash = hashArr[i]
    const isDup = existingHashSet.has(dedupeHash) || existingUrlSet.has(raw.url)
    if (isDup) dupCount++

    items.push({
      id: dedupeHash,                        // ← 确定性 ID（computeDedupeHash 返回 32 字符 hex）
      sourceId: source.id,
      externalId: null,
      externalUrl: raw.url,
      externalTitle: raw.title ?? null,
      externalSummary: raw.summary ?? null,
      externalAuthor: raw.author ?? null,
      externalPublishedAt: raw.published_at ?? null,
      collectedAt: now,
      hash: dedupeHash,
      discoveryStatus: isDup ? 'duplicated' : 'collected',
      promotedArticleId: null,
      deduplicatedBy: null,
      fetchStatus: null,
      fetchError: null,
      retryCount: 0,
    })
  }

  const newCount = rawItems.length - dupCount

  // ===== 【D1 batch 合并 INSERT】=====
  // Cloudflare D1 官方类型（@cloudflare/workers-types）：
  //   env.DB.batch(D1PreparedStatement[]): Promise<D1Result<T>[]>  —— 返回数组！
  //   D1Result<T> = { success: true, meta: D1Meta, results: T[] }
  //   D1Meta = { changes, last_row_id, duration, rows_read, rows_written, ... }
  // Cloudflare D1 .batch() 默认是事务：任何一条 SQL 失败 → 全部回滚
  // 关键策略：用 INSERT OR IGNORE，每条都是独立有效 SQL（主键冲突静默跳过）→ 事务永远能提交
  // insertedCount = result[].reduce(sum, r.meta.changes)  —— 每条 changes 之和
  //
  // 幂等性（三层保障）：
  //   1. 查重前置：内存 Set 判 hash/url 是否已存在 → duplicated
  //   2. INSERT OR IGNORE：主键 id 冲突时静默（兜底）
  //   3. items 构造时 duplicated 标记的 id 也会生成新 UUID，但 OR IGNORE 保证不重复
  //
  // D1 参数/查询限制：
  //   INSERT 16 参数/行 × items.length；每条 < 100 上限
  //   5 来源并行 D1 查询数：5 batch + 11 查重 + 5 audit = 21（< 50 限制）
  //   主 batch 异常时：fallback 单条 run()（独立 try/catch，不阻塞其他）
  //   fallback 最坏 D1 查询数：items.length × 单条（仅主 batch 完全不可用时）

  let insertedCount = 0
  const batchErrors: string[] = []

  // ===== 只 INSERT discovery_status !== 'duplicated' 的条目 =====
  // 查重标记的 duplicated 项已有数据库记录，不重复写入
  // （但如果数据库里被人工删了，下轮采集会重新入队 → 正常行为）
  const itemsToInsert = items.filter(it => it.discoveryStatus !== 'duplicated')

  if (itemsToInsert.length > 0) {
    // INSERT OR IGNORE：主键 id 冲突时静默跳过（兜底幂等）
    // 关键：created_at/updated_at 是 NOT NULL 但 Drizzle $defaultFn 不自动建 DB DEFAULT
    // 必须显式传这两个字段，否则 INSERT OR IGNORE 静默跳过（违反 NOT NULL）
    const INSERT_SQL = `INSERT OR IGNORE INTO insight_discovery_items
      (id, source_id, external_id, external_url, external_title, external_summary,
       external_author, external_published_at, collected_at, hash, discovery_status,
       promoted_article_id, deduplicated_by, fetch_status, fetch_error, retry_count,
       created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

    try {
      // 关键：Cloudflare D1PreparedStatement.bind() 返回同一个对象（chainable，修改状态）
      // 必须每个 item 先 prepare 再 bind，创建独立的 D1PreparedStatement
      const bound = itemsToInsert.map((it) =>
        env.DB.prepare(INSERT_SQL).bind(
          it.id, it.sourceId, it.externalId, it.externalUrl, it.externalTitle,
          it.externalSummary, it.externalAuthor, it.externalPublishedAt, it.collectedAt,
          it.hash, it.discoveryStatus, it.promotedArticleId, it.deduplicatedBy,
          it.fetchStatus, it.fetchError, it.retryCount,
          it.collectedAt, it.collectedAt, // created_at, updated_at — NOT NULL, 显式传
        ),
      )

      // ===== 主 batch：env.DB.batch() 返回 Promise<D1Result<unknown>[]> —— 无 as any =====
      const batchResults = await env.DB.batch(bound)

      // 所有 D1Result 都应该 success=true（INSERT OR IGNORE 不会失败）
      // 汇总每条的 meta.changes
      let stmtIdx = 0
      for (const r of batchResults) {
        if (r?.success !== true) {
          batchErrors.push(`batch stmt ${stmtIdx}: ${r?.error ?? '(unknown error)'}`)
          console.error('[Discovery batch stmt fail]', source.id, `stmt=${stmtIdx}`, r?.error)
        }
        stmtIdx++
      }
      insertedCount = batchResults.reduce((sum, r) => sum + (r?.meta?.changes ?? 0), 0)
      console.log('[Discovery batch]', source.id, JSON.stringify({
        itemsToInsert: itemsToInsert.length,
        insertedCount,
        batchErrors: batchErrors.length,
      }))
    } catch (e: unknown) {
      // ===== 取消 fallback：batch 异常 → 该来源本次采集失败 =====
      // 原因：fallback 50 次 run() 会超限，且下一次 Cron/HTTP 触发会重试（幂等）
      const msg = e instanceof Error ? e.message : String(e)
      batchErrors.push(`batch call exception: ${msg}`)
      console.error('[Discovery batch call error]', source.id, msg)
      insertedCount = 0
    }
  }

  await audit(db, actor?.id ?? null, 'insight.discovery_triggered', 'insight_source', source.id, {
    parserType: source.parserType,
    totalItems: rawItems.length,
    newCount,
    dupCount,
    insertedCount,
    batchErrors: batchErrors.length,
  })

  return {
    sourceId: source.id,
    totalItems: rawItems.length,
    newCount,
    dupCount,
    insertedCount,
    batchErrors,
    items,
  }
}

// ============ Discovery Items CRUD ============

export interface ListDiscoveryFilter {
  sourceId?: string
  discoveryStatus?: string
  q?: string
  hash?: string
  page?: number
  limit?: number
}

export async function listDiscoveryItems(
  env: Env,
  filter: ListDiscoveryFilter = {},
) {
  const db = createDb(env)
  const page = filter.page ?? 1
  const limit = filter.limit ?? 50
  const offset = (page - 1) * limit

  const conditions: any[] = []
  if (filter.sourceId) conditions.push(eq(insightDiscoveryItems.sourceId, filter.sourceId))
  if (filter.discoveryStatus) conditions.push(eq(insightDiscoveryItems.discoveryStatus, filter.discoveryStatus as 'collected' | 'duplicated' | 'queued' | 'drafted' | 'promoted'))
  if (filter.hash) conditions.push(eq(insightDiscoveryItems.hash, filter.hash))
  if (filter.q) {
    const q = `%${filter.q}%`
    conditions.push(or(
      like(insightDiscoveryItems.externalTitle, q),
      like(insightDiscoveryItems.externalSummary, q),
    ))
  }

  const items = await db
    .select()
    .from(insightDiscoveryItems)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(insightDiscoveryItems.collectedAt))
    .limit(limit)
    .offset(offset)

  // 单独 count query
  const totalRows = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(insightDiscoveryItems)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
  const total = totalRows[0]?.count ?? 0

  return { items, total, page, limit }
}

export async function promoteToArticle(
  env: Env,
  itemId: string,
  actor: User,
) {
  const db = createDb(env)

  // 查找 discovery item
  const itemRows = await db
    .select()
    .from(insightDiscoveryItems)
    .where(eq(insightDiscoveryItems.id, itemId))
    .limit(1)

  const item = itemRows[0]
  if (!item) throw new InsightServiceError(404, 'DISCOVERY_ITEM_NOT_FOUND', 'Discovery item not found')

  await audit(db, actor.id, 'insight.discovery_promoted', 'insight_discovery_item', itemId)

  // 更新 discovery item 状态为 promoted
  const now = new Date().toISOString()
  const articleId = crypto.randomUUID()

  await db
    .update(insightDiscoveryItems)
    .set({
      discoveryStatus: 'promoted' as const,
      promotedArticleId: articleId,
      updatedAt: now,
    })
    .where(eq(insightDiscoveryItems.id, itemId))

  return {
    articleId,
    itemId,
    slug: slugifyTitle(item.externalTitle ?? 'promoted'),
    createdAt: now,
  }
}

export async function markDuplicate(
  env: Env,
  itemId: string,
  primaryId: string,
  actor: User,
): Promise<void> {
  const db = createDb(env)
  const now = new Date().toISOString()

  await db
    .update(insightDiscoveryItems)
    .set({
      discoveryStatus: 'duplicated' as const,
      deduplicatedBy: primaryId,
      updatedAt: now,
    })
    .where(eq(insightDiscoveryItems.id, itemId))

  await audit(db, actor.id, 'insight.discovery_marked_duplicate', 'insight_discovery_item', itemId, { primaryId })
}

export async function retryItem(env: Env, itemId: string): Promise<void> {
  const db = createDb(env)
  const now = new Date().toISOString()

  await db
    .update(insightDiscoveryItems)
    .set({
      discoveryStatus: 'collected' as const,
      deduplicatedBy: null,
      retryCount: 0,
      updatedAt: now,
    })
    .where(eq(insightDiscoveryItems.id, itemId))
}
