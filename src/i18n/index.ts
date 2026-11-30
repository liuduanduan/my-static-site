/**
 * SOLVE ONE 国际化模块
 *
 * 自动识别优先级（首次访问）：
 * 1. localStorage 中已保存的用户偏好（手动选择）
 * 2. 后端通过 Accept-Language + Cloudflare 地理位置 + Cookie 计算出的初始语言
 *    （通过 window.__INITIAL_LOCALE__ 注入，由 server/index.ts 在 SSR 入口注入；SPA 模式下走 fallback）
 * 3. 浏览器 navigator.languages / Accept-Language
 * 4. 默认 zh-CN
 *
 * 用户手动切换后写入 localStorage 和 Cookie，登录后同步到 D1。
 */

import { createI18n } from 'vue-i18n'
import type { I18n } from 'vue-i18n'

import zhCN from './locales/zh-CN.json'
import en from './locales/en.json'
import ja from './locales/ja.json'
import ko from './locales/ko.json'
import vi from './locales/vi.json'
import es from './locales/es.json'

export const SUPPORTED_LOCALES = ['zh-CN', 'en', 'ja', 'ko', 'vi', 'es'] as const
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number]

export const DEFAULT_LOCALE: SupportedLocale = 'zh-CN'
export const FALLBACK_LOCALE: SupportedLocale = 'en'

export const LOCALE_LABELS: Record<SupportedLocale, string> = {
  'zh-CN': '简体中文',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
  vi: 'Tiếng Việt',
  es: 'Español',
}

export const STORAGE_KEY = 'solve_one_locale'
export const COOKIE_KEY = 'solve_one_locale'
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 365 // 1 year

export const messages = {
  'zh-CN': zhCN,
  en,
  ja,
  ko,
  vi,
  es,
}

/**
 * 把任意 BCP-47 标签或国家代码标准化到 SUPPORTED_LOCALES 之一。
 * 例如：
 *   zh, zh-Hans, zh-CN, zh-Hans-CN -> zh-CN
 *   en-US, en-GB -> en
 *   ja-JP -> ja
 *   无法识别 -> null
 */
export function normalizeLocale(input: string | null | undefined): SupportedLocale | null {
  if (!input) return null
  const tag = input.trim().toLowerCase()
  if (!tag) return null

  // 精确匹配
  for (const loc of SUPPORTED_LOCALES) {
    if (loc.toLowerCase() === tag) return loc
  }

  // 取主语言子标签
  const primary = tag.split(/[-_]/)[0]
  switch (primary) {
    case 'zh':
      return 'zh-CN'
    case 'en':
      return 'en'
    case 'ja':
      return 'ja'
    case 'ko':
      return 'ko'
    case 'vi':
      return 'vi'
    case 'es':
      return 'es'
    default:
      return null
  }
}

/**
 * 从浏览器 Accept-Language / navigator.languages 推断语言。
 * 仅在无用户偏好、无后端注入时使用。
 */
export function detectFromNavigator(): SupportedLocale | null {
  if (typeof navigator === 'undefined') return null
  const candidates = navigator.languages?.length
    ? navigator.languages
    : [navigator.language]
  for (const lang of candidates) {
    const loc = normalizeLocale(lang)
    if (loc) return loc
  }
  return null
}

/**
 * 创建 vue-i18n 实例
 */
export function createI18nInstance(initialLocale: SupportedLocale): I18n {
  return createI18n({
    legacy: false,
    locale: initialLocale,
    fallbackLocale: FALLBACK_LOCALE,
    messages,
    globalInjection: true,
    missingWarn: false,
    fallbackWarn: false,
  })
}
