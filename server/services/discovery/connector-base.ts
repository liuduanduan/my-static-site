/**
 * SOLVE ONE — Discovery Connector 基础接口（Migration 0017）
 */

export type ConnectorErrorCode =
  | 'API_RATE_LIMITED'
  | 'API_OFFLINE'
  | 'API_AUTH_FAILED'
  | 'SOURCE_PROHIBITED'
  | 'LICENSE_UNKNOWN'
  | 'UNKNOWN'

export class ConnectorError extends Error {
  constructor(
    public readonly code: ConnectorErrorCode,
    message: string,
    public readonly retryAfterSec?: number,
  ) {
    super(message)
    this.name = 'ConnectorError'
  }
}

/** 来源平台的 Connector 抽象。每个平台实现一个。 */
export interface DiscoveryConnector {
  /** 这个 connector 处理哪个 source_type。 */
  readonly sourceType: string

  /** 验证来源配置（返回 void 表示 OK，throw 表示配置不合法）。 */
  validateConfig(config: Record<string, unknown>): void

  /** 是否能检测内容许可（Stack Exchange 可以，知乎手工不行）。 */
  readonly supportsLicenseDetection: boolean

  /**
   * 发现问题列表。
   * @param params 发现参数（关键词、tag、时间范围等）
   * @param source 来源数据库行
   * @returns 发现结果摘要 + 要入库的 import 输入项
   */
  discover(params: Record<string, unknown>, source: DiscoverySourceRef): Promise<DiscoverResult>

  /** 连接器是否有自己的测试模式（返回空，不发真实请求）。 */
  isTestMode(source: DiscoverySourceRef): boolean
}

/** 来源引用（足够给 connector 用）。 */
export interface DiscoverySourceRef {
  id: string
  sourceType: string
  sourceName: string
  apiEndpoint: string | null
  permissionStatus: 'allowed' | 'restricted' | 'prohibited'
  enabled: number
  commercialUseAllowed: number
  config: string // JSON
}

/** connector.discover 的返回值。 */
export interface DiscoverResult {
  /** 来源平台返回的原始问题总数（不受 max_items 限制）。 */
  totalAvailable: number
  /** 本次实际拉取并尝试入库的数量。 */
  attempted: number
  /** 去重后实际新入库的数量。 */
  collected: number
  /** 因许可/限流被跳过的数量。 */
  rejected: number
  /** 用于断点续取的游标。 */
  cursorPosition?: string
  /** API 返回的错误（如有）。 */
  error?: string
  /** 要写入 discovery_imports 的原始项（services 层负责 upsert）。 */
  items: RawImportItem[]
}

/** connector 产出的原始 import 输入项。 */
export interface RawImportItem {
  sourcePostId: string
  sourceUrl: string
  sourceTitle: string
  sourceBody?: string
  sourceAuthor?: string
  sourceAuthorUrl?: string
  originalCreatedAt?: string
  sourceScore?: number
  sourceAnswerCount?: number
  sourceViewCount?: number
  sourceScoreUpdatedAt?: string
  /** 必须来自来源 API 返回值，不自己猜。 */
  contentLicense?: string
  licenseVersion?: string
  licenseUrl?: string
  attributionText?: string
  commercialUseAllowed?: boolean
  permissionStatus?: 'approved_open_license' | 'link_only' | 'pending_review'
  /** 外部方案（回答），可选。 */
  solutions?: RawSolutionItem[]
}

export interface RawSolutionItem {
  sourceAnswerId: string
  sourceAuthor?: string
  sourceAuthorUrl?: string
  sourceBody: string
  sourceScore?: number
  originalCreatedAt?: string
  accepted?: boolean
  contentLicense?: string
  licenseVersion?: string
  licenseUrl?: string
  attributionText?: string
}

// ============ 通用工具函数 ============

/** URL 规范化：去锚点、去 tracking query params、统一 https。 */
export function urlNormalize(raw: string): string {
  if (!raw) return raw
  try {
    const url = new URL(raw)
    // 去掉 hash
    url.hash = ''
    // 去掉 tracking 参数，但保留 id= / v= / question_id= 等业务必要的
    const keepKeys = new Set(['v', 'id', 'question', 'answer', 'post', 'page', 'p', 't', 'q', 'tagged', 'site'])
    const keysToRemove: string[] = []
    url.searchParams.forEach((_, k) => {
      if (!keepKeys.has(k)) keysToRemove.push(k)
    })
    keysToRemove.forEach((k) => url.searchParams.delete(k))
    return url.toString()
  } catch {
    return raw
  }
}

/** 生成去重 key。 */
export function dedupKey(sourceId: string, sourcePostId: string): string {
  return `${sourceId}:${sourcePostId}`
}

/** 解析 source.config JSON。 */
export function parseConfig(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw) as Record<string, unknown>
  } catch {
    return {}
  }
}
