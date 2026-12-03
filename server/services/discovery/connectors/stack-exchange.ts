/**
 * SOLVE ONE — Stack Exchange API v2.3 Connector
 *
 * 官方 API 文档：https://api.stackexchange.com/docs
 *
 * 合规要点：
 * - 必须显示 source.StackExchange.com 来源、原作者用户名、原始链接
 * - API 返回的 content_license 字段直接使用，不自己猜测
 * - 未授权 key 300 请求/天，授权 key 10000 请求/天
 * - 单次 discover 串行请求，不并发
 * - prohibited 来源直接返回 SOURCE_PROHIBITED 错误，不发任何网络请求
 *
 * Migration 0017
 */

import { ConnectorError, type DiscoveryConnector, type DiscoverResult, type DiscoverySourceRef, type RawImportItem, type RawSolutionItem, parseConfig } from '../connector-base'

const API_BASE = 'https://api.stackexchange.com/2.3'
const MAX_ITEMS_PER_RUN = 100 // 硬上限
const RATE_LIMIT_UNAUTHORIZED = 300 // 未授权 key：300 req/day
const RATE_LIMIT_AUTHORIZED = 10_000 // 授权 key：10000 req/day
const RATE_LIMIT_RETRY_HEADER = 'retry-after'
const MAX_RETRY_SEC = 30

interface StackExchangeConfig {
  sites?: string[] // 要采集的 site 列表，例如 ['stackoverflow', 'serverfault']
  apiKey?: string
  testMode?: boolean
}

/** Stack Exchange 的时间戳是 Unix 秒，API 入参需要 fromdate / todate。 */
function toUnixSeconds(iso: string | undefined): number | undefined {
  if (!iso) return undefined
  const ms = Date.parse(iso)
  if (isNaN(ms)) return undefined
  return Math.floor(ms / 1000)
}

export class StackExchangeConnector implements DiscoveryConnector {
  readonly sourceType = 'stack_exchange'
  readonly supportsLicenseDetection = true

  /** 内存计数器：每天重置。Map<sourceId, { count, resetAt }> */
  private static readonly rateLimiters = new Map<string, { count: number; resetAt: number }>()

  validateConfig(config: Record<string, unknown>): void {
    const sites = (config.sites as string[] | undefined) ?? []
    if (!Array.isArray(sites) || sites.length === 0) {
      throw new ConnectorError('SOURCE_PROHIBITED', 'Stack Exchange config requires at least one site')
    }
    if (sites.some((s) => typeof s !== 'string' || !s.trim())) {
      throw new ConnectorError('SOURCE_PROHIBITED', 'Site must be non-empty strings')
    }
  }

  isTestMode(source: DiscoverySourceRef): boolean {
    const cfg = parseConfig(source.config) as StackExchangeConfig & Record<string, unknown>
    return cfg.testMode === true
  }

  async discover(
    params: Record<string, unknown>,
    source: DiscoverySourceRef,
  ): Promise<DiscoverResult> {
    // === 第一步：检查来源是否允许 ===
    if (source.permissionStatus === 'prohibited') {
      throw new ConnectorError('SOURCE_PROHIBITED', 'This source is prohibited — no HTTP request sent')
    }
    if (source.enabled !== 1) {
      throw new ConnectorError('SOURCE_PROHIBITED', 'Source is disabled')
    }

    const cfg = parseConfig(source.config) as StackExchangeConfig & Record<string, unknown>
    this.validateConfig(cfg)

    // === 测试模式：直接返回空，不发真实请求 ===
    if (cfg.testMode === true) {
      return {
        totalAvailable: 0,
        attempted: 0,
        collected: 0,
        rejected: 0,
        cursorPosition: undefined,
        items: [],
      }
    }

    // === 第二步：限流检查 ===
    this.checkRateLimit(source.id, cfg.apiKey)

    // === 第三步：构造请求参数 ===
    const sites = cfg.sites!
    const maxItems = Math.min(Number(params.max_items ?? 50), MAX_ITEMS_PER_RUN)
    const fromDate = toUnixSeconds(params.from_date as string | undefined)
    const toDate = toUnixSeconds(params.to_date as string | undefined)

    const collected: RawImportItem[] = []
    let totalAvailable = 0
    let hasMore = true
    let page = 1
    let rejected = 0

    while (hasMore && collected.length < maxItems) {
      const itemsLeft = maxItems - collected.length
      const itemsThisPage = Math.min(itemsLeft, 50) // Stack Exchange 每页最多 50（未授权）
      const site = sites[(page - 1) % sites.length] // 轮询 sites

      const qs = new URLSearchParams({
        site,
        order: 'desc',
        sort: (params.sort as string) ?? 'votes',
        page: String(page),
        pagesize: String(itemsThisPage),
      })
      if (params.q) qs.set('q', params.q as string)
      if (params.tags) qs.set('tagged', (params.tags as string[]).join(';'))
      if (params.min_score) qs.set('min', String(params.min_score))
      if (fromDate) qs.set('fromdate', String(fromDate))
      if (toDate) qs.set('todate', String(toDate))
      if (params.accepted_only) qs.set('accepted', 'True')
      qs.set('filter', 'default.withbody') // 包含 body 字段
      qs.set('key', cfg.apiKey ?? '')

      // === 发请求（带 429 重试） ===
      const url = `${API_BASE}/questions?${qs.toString()}`
      const response = await this.fetchWithRetry(url, source.id)

      if (!response.ok) {
        // 400 参数错 / 401 key 无效 / 500 源端错误
        if (response.status === 401 || response.status === 403) {
          throw new ConnectorError('API_AUTH_FAILED', `Stack Exchange API auth failed: ${response.status}`)
        }
        throw new ConnectorError('API_OFFLINE', `Stack Exchange API returned ${response.status}: ${await response.text()}`)
      }

      const data: StackExchangeQuestionsResponse = await response.json()
      totalAvailable = data.total ?? totalAvailable
      hasMore = Boolean(data.has_more)

      // === 转换 ===
      for (const q of data.items) {
        // 回答数过滤
        if (params.min_answers !== undefined && (q.answer_count ?? 0) < Number(params.min_answers)) {
          rejected++
          continue
        }

        const importItem = this.toImportItem(q, source.sourceName)
        collected.push(importItem)
      }

      page++
      this.bumpRateLimit(source.id)
    }

    return {
      totalAvailable,
      attempted: collected.length + rejected,
      collected: collected.length,
      rejected,
      cursorPosition: hasMore ? `page=${page};sites=${sites.join(',')}` : undefined,
      items: collected,
    }
  }

  // ============ 内部 ============

  private checkRateLimit(sourceId: string, apiKey?: string) {
    const limiter = StackExchangeConnector.rateLimiters.get(sourceId)
    const now = Date.now()
    const limit = apiKey ? RATE_LIMIT_AUTHORIZED : RATE_LIMIT_UNAUTHORIZED

    if (!limiter || now > limiter.resetAt) {
      StackExchangeConnector.rateLimiters.set(sourceId, { count: 0, resetAt: now + 24 * 60 * 60 * 1000 })
      return
    }
    if (limiter.count >= limit) {
      const remainingSec = Math.ceil((limiter.resetAt - now) / 1000)
      throw new ConnectorError('API_RATE_LIMITED', `Rate limit reached (${limit}/day). Reset in ${remainingSec}s`, remainingSec)
    }
  }

  private bumpRateLimit(sourceId: string) {
    const limiter = StackExchangeConnector.rateLimiters.get(sourceId)
    if (limiter) limiter.count++
  }

  private async fetchWithRetry(url: string, sourceId: string): Promise<Response> {
    let response = await fetch(url)
    this.bumpRateLimit(sourceId)

    if (response.status === 429) {
      // 等 retry_after 秒再重试 1 次
      const header = response.headers.get(RATE_LIMIT_RETRY_HEADER)
      const retrySec = Math.min(Number(header) || 5, MAX_RETRY_SEC)
      await new Promise((resolve) => setTimeout(resolve, retrySec * 1000))

      response = await fetch(url)
      this.bumpRateLimit(sourceId)
    }

    return response
  }

  private toImportItem(q: StackExchangeQuestion, sourceName: string): RawImportItem {
    const license = q.content_license?.name ?? undefined
    const licenseUrl = q.content_license?.url ?? undefined
    const hasLicense = Boolean(license)

    // attribution 快照
    const authorName = q.owner?.display_name
    const authorUrl = q.owner?.link
    const questionUrl = q.link
    const attributionText = `Source: ${questionUrl} by ${authorName ?? 'unknown'} (${sourceName})`

    // 方案列表（questions API 默认不返回 answers，需要单独请求）
    // 但 Stack Exchange filter 可以包含 answers，我们先返回空数组
    // 完整 answers 采集由 services 层后续按需调用 fetchAnswers 方法
    const solutions: RawSolutionItem[] = []

    return {
      sourcePostId: String(q.question_id),
      sourceUrl: q.link,
      sourceTitle: q.title,
      sourceBody: q.body ?? undefined,
      sourceAuthor: authorName,
      sourceAuthorUrl: authorUrl,
      originalCreatedAt: q.creation_date ? new Date(q.creation_date * 1000).toISOString() : undefined,
      sourceScore: q.score,
      sourceAnswerCount: q.answer_count,
      sourceViewCount: q.view_count,
      sourceScoreUpdatedAt: new Date().toISOString(),
      // Stack Exchange 明确的 CC BY-SA 条款 → approved_open_license
      // 但我们只存 API 返回值，最终判断由管理员审核决定
      contentLicense: license,
      licenseVersion: license?.includes('4.0') ? '4.0' : license?.includes('3.0') ? '3.0' : undefined,
      licenseUrl,
      attributionText,
      // 初步标记：有 license 就认为有授权，但 permission_status 最终由审核决定
      permissionStatus: hasLicense ? 'pending_review' : 'pending_review',
      solutions,
    }
  }

  /** 批量采集指定问题的 answers（独立于 discover，按需调用）。 */
  async fetchAnswersFor(questionIds: string[], source: DiscoverySourceRef): Promise<RawSolutionItem[]> {
    if (source.permissionStatus === 'prohibited') return []
    const cfg = parseConfig(source.config) as StackExchangeConfig & Record<string, unknown>
    this.checkRateLimit(source.id, cfg.apiKey)

    const ids = questionIds.join(';')
    const site = (cfg.sites ?? ['stackoverflow'])[0]
    const qs = new URLSearchParams({
      site,
      order: 'desc',
      sort: 'votes',
      pagesize: '30',
      filter: 'default.withbody',
      key: cfg.apiKey ?? '',
    })

    const url = `${API_BASE}/questions/${ids}/answers?${qs.toString()}`
    const response = await this.fetchWithRetry(url, source.id)

    if (!response.ok) return []

    const data = await response.json() as { items: StackExchangeAnswer[] }
    return data.items.map<RawSolutionItem>((a) => ({
      sourceAnswerId: String(a.answer_id),
      sourceAuthor: a.owner?.display_name,
      sourceAuthorUrl: a.owner?.link,
      sourceBody: a.body ?? '',
      sourceScore: a.score,
      originalCreatedAt: a.creation_date ? new Date(a.creation_date * 1000).toISOString() : undefined,
      accepted: Boolean(a.is_accepted),
      contentLicense: a.content_license?.name,
      licenseVersion: a.content_license?.name?.includes('4.0') ? '4.0' : undefined,
      licenseUrl: a.content_license?.url,
    }))
  }
}

// ============ Stack Exchange API 类型（最小子集） ============

interface StackExchangeQuestion {
  question_id: number
  title: string
  body?: string
  link: string
  creation_date: number
  score?: number
  answer_count?: number
  view_count?: number
  is_answered?: boolean
  owner?: { display_name: string; link?: string }
  content_license?: { name: string; url?: string }
}

interface StackExchangeAnswer {
  answer_id: number
  body?: string
  score?: number
  is_accepted?: boolean
  creation_date?: number
  owner?: { display_name: string; link?: string }
  content_license?: { name: string; url?: string }
}

interface StackExchangeQuestionsResponse {
  items: StackExchangeQuestion[]
  has_more: boolean
  total?: number
  quota_remaining?: number
}
