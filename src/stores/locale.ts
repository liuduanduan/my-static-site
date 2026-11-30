import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
  STORAGE_KEY,
  COOKIE_KEY,
  COOKIE_MAX_AGE,
  normalizeLocale,
  detectFromNavigator,
  type SupportedLocale,
} from '@/i18n'

/**
 * 读取 Cookie
 */
function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]!) : null
}

/**
 * 写入 Cookie（路径根，1 年过期）
 */
function writeCookie(name: string, value: string, maxAge: number) {
  if (typeof document === 'undefined') return
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; SameSite=Lax`
}

export const useLocaleStore = defineStore('locale', () => {
  const currentLocale = ref<SupportedLocale>(DEFAULT_LOCALE)
  const isUserChosen = ref(false) // 是否是用户手动选择的（登录后需要同步到后端）

  const supportedLocales = computed(() => SUPPORTED_LOCALES)

  /**
   * 初始化语言。优先级：
   * 1. localStorage（用户手动选择过）
   * 2. Cookie（用户偏好，与 localStorage 保持一致）
   * 3. navigator.languages / Accept-Language（浏览器默认）
   * 4. 默认 zh-CN
   *
   * 注意：IP 地理位置识别在 server/middleware/locale.ts 处理，
   * 前端只会在没有任何偏好时读取 navigator；服务端会通过 Set-Cookie 告知前端偏好。
   */
  async function initLocale() {
    if (typeof window === 'undefined') {
      currentLocale.value = DEFAULT_LOCALE
      return
    }

    // 1. localStorage（最高优先级：用户手动选择）
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      const loc = normalizeLocale(stored)
      if (loc) {
        currentLocale.value = loc
        isUserChosen.value = true
        syncDocumentLang()
        return
      }
    } catch (e) {
      console.warn('[locale] localStorage read failed', e)
    }

    // 2. Cookie
    const cookie = readCookie(COOKIE_KEY)
    const cookieLoc = normalizeLocale(cookie)
    if (cookieLoc) {
      currentLocale.value = cookieLoc
      isUserChosen.value = true
      syncDocumentLang()
      return
    }

    // 3. 浏览器默认语言
    const navLoc = detectFromNavigator()
    if (navLoc) {
      currentLocale.value = navLoc
      syncDocumentLang()
      // 持久化到 Cookie，下次访问服务端可以读取
      writeCookie(COOKIE_KEY, navLoc, COOKIE_MAX_AGE)
      return
    }

    // 4. 默认 zh-CN
    currentLocale.value = DEFAULT_LOCALE
    syncDocumentLang()
  }

  /**
   * 用户手动切换语言（导航栏切换器调用）
   * 优先级最高，会覆盖所有自动识别
   */
  function setLocale(locale: SupportedLocale) {
    if (!SUPPORTED_LOCALES.includes(locale)) {
      console.warn(`[locale] Unsupported locale: ${locale}`)
      return
    }
    currentLocale.value = locale
    isUserChosen.value = true
    syncDocumentLang()

    // 持久化到 localStorage 和 Cookie
    try {
      localStorage.setItem(STORAGE_KEY, locale)
    } catch (e) {
      console.warn('[locale] localStorage write failed', e)
    }
    writeCookie(COOKIE_KEY, locale, COOKIE_MAX_AGE)
  }

  /**
   * 同步 html lang 属性（无障碍 + SEO）
   */
  function syncDocumentLang() {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = currentLocale.value
    }
  }

  return {
    currentLocale,
    isUserChosen,
    supportedLocales,
    initLocale,
    setLocale,
  }
})
