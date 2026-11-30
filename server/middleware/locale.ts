/**
 * 语言识别中间件
 *
 * 优先级（首次访问）：
 * 1. Cookie 中已保存的用户偏好
 * 2. Accept-Language 请求头
 * 3. Cloudflare request.cf.country（仅作辅助判断，绝不存储 IP）
 * 4. 默认 zh-CN
 *
 * 注意：手动选择的语言由前端写入 solve_one_locale Cookie，优先级最高。
 * 服务端只读不写偏好；登录用户可在个人中心保存语言到 D1。
 */

import type { Context, Next } from 'hono'

const SUPPORTED = ['zh-CN', 'en', 'ja', 'ko', 'vi', 'es'] as const
type Supported = (typeof SUPPORTED)[number]

const DEFAULT: Supported = 'zh-CN'

// 国家代码 → 语言建议（仅作辅助，绝不 1:1 映射）
// 例：日本用户可能用英文浏览器；中国用户可能用英文 OS。所以优先级低于 Accept-Language。
const COUNTRY_HINT: Record<string, Supported> = {
  CN: 'zh-CN',
  TW: 'zh-CN', // 繁体用户暂时回落到简体（阶段 8 可加 zh-TW）
  HK: 'zh-CN',
  SG: 'zh-CN',
  JP: 'ja',
  KR: 'ko',
  VN: 'vi',
  ES: 'es',
  MX: 'es',
  AR: 'es',
  CO: 'es',
  US: 'en',
  GB: 'en',
  CA: 'en',
  AU: 'en',
}

function normalize(input: string | null | undefined): Supported | null {
  if (!input) return null
  const tag = input.trim().toLowerCase()
  for (const loc of SUPPORTED) {
    if (loc.toLowerCase() === tag) return loc
  }
  const primary = tag.split(/[-_]/)[0]
  switch (primary) {
    case 'zh': return 'zh-CN'
    case 'en': return 'en'
    case 'ja': return 'ja'
    case 'ko': return 'ko'
    case 'vi': return 'vi'
    case 'es': return 'es'
    default: return null
  }
}

function parseAcceptLanguage(header: string | null): Supported | null {
  if (!header) return null
  // 解析形如 "zh-CN,zh;q=0.9,en;q=0.8"
  const items = header
    .split(',')
    .map((part) => {
      const [tag, qStr] = part.trim().split(';')
      const q = qStr?.startsWith('q=') ? parseFloat(qStr.slice(2)) : 1
      return { tag: tag ?? '', q }
    })
    .filter((it) => it.tag)
    .sort((a, b) => b.q - a.q)

  for (const it of items) {
    const loc = normalize(it.tag)
    if (loc) return loc
  }
  return null
}

export async function localeMiddleware(c: Context, next: Next) {
  // 1. Cookie 中的用户偏好
  const cookieHeader = c.req.header('Cookie') ?? ''
  const cookieMatch = cookieHeader.match(/(?:^|;\s*)solve_one_locale=([^;]+)/)
  const cookieLocale = normalize(cookieMatch ? decodeURIComponent(cookieMatch[1]!) : null)

  // 2. Accept-Language
  const acceptLocale = parseAcceptLanguage(c.req.header('Accept-Language') ?? null)

  // 3. Cloudflare 国家代码（辅助）
  const country = (c.req.raw as Request & { cf?: { country?: string } }).cf?.country
  const countryLocale = country ? (COUNTRY_HINT[country] ?? null) : null

  const detected: Supported = cookieLocale ?? acceptLocale ?? countryLocale ?? DEFAULT

  c.set('detectedLocale', detected)
  c.set('country', country)

  // 在响应头中告知前端识别结果（便于前端调试，不参与渲染逻辑）
  c.header('X-Detected-Locale', detected)

  await next()
}
