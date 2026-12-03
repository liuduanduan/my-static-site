/**
 * AI INSIGHT 1.0 — AI Provider Service
 *
 * OpenAI-compatible endpoint 统一调用层（所有主流 AI 厂商兼容 /v1/chat/completions）。
 * 错误不吞，让上层决定 fallback。
 */

import { and, eq } from 'drizzle-orm'
import { createDb } from '../../db'
import { insightAiProviders, insightAiProcessings } from '../../db/schema'
import { audit } from '../../utils/audit'
import type { Env } from '../../types/env'
import type { User } from '../../db/schema'
import { InsightServiceError } from './articles'

export class ConnectorError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly responseBody?: unknown,
  ) {
    super(message)
    this.name = 'ConnectorError'
  }
}

export interface CallOptions {
  maxTokens?: number
  temperature?: number
  systemPrompt?: string
}

// ============ Provider CRUD ============

export async function listProviders(env: Env) {
  const db = createDb(env)
  return await db.select().from(insightAiProviders).where(eq(insightAiProviders.enabled, 1))
}

export async function getDefaultProvider(env: Env) {
  const db = createDb(env)
  const rows = await db
    .select()
    .from(insightAiProviders)
    .where(and(eq(insightAiProviders.isDefault, 1), eq(insightAiProviders.enabled, 1)))
    .limit(1)
  return rows[0] ?? null
}

export async function getProvider(env: Env, providerId: string) {
  const db = createDb(env)
  const rows = await db
    .select()
    .from(insightAiProviders)
    .where(eq(insightAiProviders.id, providerId))
    .limit(1)
  const row = rows[0]
  if (!row) throw new InsightServiceError(404, 'PROVIDER_NOT_FOUND', `Provider ${providerId} not found`)
  return row
}

export async function createProvider(
  env: Env,
  input: { slug: string; name: string; providerType: string; apiEndpoint: string; apiKeyEnv: string; modelName: string; isDefault?: boolean; enabled?: boolean; rateLimitPerMin?: number; costPer1kTokens?: number },
  actor?: User | null,
) {
  const db = createDb(env)
  const now = new Date().toISOString()
  const id = crypto.randomUUID()

  const row: any = {
    id,
    slug: input.slug,
    name: input.name,
    providerType: input.providerType as any,
    apiEndpoint: input.apiEndpoint,
    apiKeyEnv: input.apiKeyEnv,
    modelName: input.modelName,
    isDefault: input.isDefault ? 1 : 0,
    enabled: input.enabled ? 1 : 0,
    rateLimitPerMin: input.rateLimitPerMin ?? 60,
    costPer1kTokens: input.costPer1kTokens ?? 0.0,
    createdAt: now,
  }

  await db.insert(insightAiProviders).values(row)

  await audit(db, actor?.id ?? null, 'insight.ai_provider_created', 'insight_ai_provider', id)
  return row
}

export async function updateProvider(
  env: Env,
  id: string,
  input: { name?: string; providerType?: string; apiEndpoint?: string; apiKeyEnv?: string; modelName?: string; isDefault?: boolean; enabled?: boolean; rateLimitPerMin?: number; costPer1kTokens?: number },
  actor: User,
) {
  const db = createDb(env)
  const setValues: Record<string, unknown> = {}
  if (input.name !== undefined) setValues.name = input.name
  if (input.providerType !== undefined) setValues.providerType = input.providerType
  if (input.apiEndpoint !== undefined) setValues.apiEndpoint = input.apiEndpoint
  if (input.apiKeyEnv !== undefined) setValues.apiKeyEnv = input.apiKeyEnv
  if (input.modelName !== undefined) setValues.modelName = input.modelName
  if (input.isDefault !== undefined) setValues.isDefault = input.isDefault ? 1 : 0
  if (input.enabled !== undefined) setValues.enabled = input.enabled ? 1 : 0
  if (input.rateLimitPerMin !== undefined) setValues.rateLimitPerMin = input.rateLimitPerMin
  if (input.costPer1kTokens !== undefined) setValues.costPer1kTokens = input.costPer1kTokens

  await db.update(insightAiProviders).set(setValues).where(eq(insightAiProviders.id, id))

  await audit(db, actor.id, 'insight.ai_provider_updated', 'insight_ai_provider', id)
  return getProvider(env, id)
}

export async function deleteProvider(
  env: Env,
  id: string,
  actor: User,
): Promise<void> {
  const db = createDb(env)
  await db.delete(insightAiProviders).where(eq(insightAiProviders.id, id))

  await audit(db, actor.id, 'insight.ai_provider_deleted', 'insight_ai_provider', id)
}

// ============ OpenAI-compatible 调用 ============

interface CallResult {
  content: string
  tokensUsed: number
  cost: number
}

async function callOpenAICompat(
  env: Env,
  provider: any,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  options: CallOptions = {},
): Promise<CallResult> {
  const apiKey = (env as any)[provider.apiKeyEnv as keyof Env] as string | undefined
  if (!apiKey) {
    throw new ConnectorError(500, 'AI_API_KEY_MISSING', `API key ${provider.apiKeyEnv} not configured`)
  }

  const url = `${provider.apiEndpoint.replace(/\/$/, '')}/chat/completions`
  let resp: Response

  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: provider.modelName,
        temperature: options.temperature ?? 0.3,
        max_tokens: options.maxTokens ?? 800,
        messages,
      }),
    })
  } catch (err: any) {
    throw new ConnectorError(502, 'AI_NETWORK_ERROR', `Network error: ${err?.message}`)
  }

  if (!resp.ok) {
    let body: unknown = null
    try { body = await resp.json() } catch { /* ignore */ }
    throw new ConnectorError(resp.status, `AI_HTTP_${resp.status}`, `AI provider error: ${resp.status}`, body)
  }

  const data: any = await resp.json()
  const content: string = data.choices?.[0]?.message?.content ?? ''
  const tokensUsed: number = data.usage?.total_tokens ?? 0

  let cost = 0
  if (tokensUsed > 0) {
    cost = Math.round((tokensUsed / 1000) * (provider.costPer1kTokens ?? 0.002) * 1_000_000) / 1_000_000
  }

  return { content, tokensUsed, cost }
}

// ============ 高层调用 ============

export async function callAI(
  env: Env,
  providerId: string | null,
  prompt: string,
  input: string,
  options: CallOptions = {},
): Promise<CallResult> {
  const provider = providerId
    ? await getProvider(env, providerId)
    : (await getDefaultProvider(env))

  if (!provider) {
    throw new InsightServiceError(503, 'AI_NOT_CONFIGURED', 'No AI provider configured')
  }

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: options.systemPrompt ?? 'You are an AI assistant for an AI research news site.' },
    { role: 'user', content: `${prompt}\n\n${input}` },
  ]

  return await callOpenAICompat(env, provider, messages, options)
}

// ============ AI Processing 记录 ============

export type AiProcessingType = 'summary' | 'classify' | 'title' | 'outline' | 'seo' | 'translate'

export async function processWithAI(
  env: Env,
  articleId: string,
  providerId: string | null,
  type: AiProcessingType,
  input: string,
  actor?: User | null,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  const prompts: Record<AiProcessingType, string> = {
    summary: '请为以下文章生成一段 150-200 字的高质量摘要，保持客观、准确。',
    classify: '请为以下文章分类（AI 模型 / AI 应用 / AI 研究 / 行业动态 / 政策法规）并给出 3-5 个关键词。',
    title: '请为以下文章生成 3 个吸引人的标题候选（每种不超过 70 字），要求清晰、有信息量。',
    outline: '请为以下文章生成结构化大纲，至少 3 个主要部分。',
    seo: '请为以下文章生成 SEO title（≤60 字符）和 meta description（≤160 字符），给出 JSON 输出。',
    translate: '请将以下文章翻译为中文（保持专业术语准确）。',
  }

  let result: CallResult
  try {
    result = await callAI(env, providerId, prompts[type], input)
  } catch (err: any) {
    result = { content: `[AI_ERROR] ${err?.message ?? 'Unknown error'}`, tokensUsed: 0, cost: 0 }
  }

  const id = crypto.randomUUID()
  const provider = providerId ? await getProvider(env, providerId).catch(() => null) : await getDefaultProvider(env)

  const row = {
    id,
    articleId,
    providerId: providerId ?? provider?.id ?? '',
    processingType: type,
    inputText: input.slice(0, 8000),
    outputText: result.content,
    modelName: provider?.modelName ?? null,
    tokensUsed: result.tokensUsed,
    costUsed: result.cost,
    userConfirmed: 0,
    replacedBy: 0,
    createdBy: actor?.id ?? null,
    createdAt: now,
  }

  await db.insert(insightAiProcessings).values(row)

  await audit(db, actor?.id ?? null, 'insight.ai_processing_created', 'insight_article', articleId, {
    processingType: type,
    tokensUsed: result.tokensUsed,
  })

  return row
}

export async function confirmAIOutput(
  env: Env,
  processingId: string,
  actor: User,
  acceptedText?: string,
): Promise<void> {
  const db = createDb(env)
  const setValues: Record<string, unknown> = { userConfirmed: 1 }
  if (acceptedText !== undefined) {
    setValues.outputText = acceptedText
  }
  await db
    .update(insightAiProcessings)
    .set(setValues)
    .where(eq(insightAiProcessings.id, processingId))

  await audit(db, actor.id, 'insight.ai_output_confirmed', 'insight_ai_processing', processingId)
}
