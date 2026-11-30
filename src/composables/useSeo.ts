import { onUnmounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'

export interface SeoOptions {
  title?: string
  description?: string
  /** 相对或绝对路径；问题详情页使用其独立 URL */
  path?: string
  type?: 'website' | 'article'
  noindex?: boolean
  image?: string | null
}

function ensureMeta(selector: string, create: () => HTMLMetaElement): HTMLMetaElement {
  const existing = document.head.querySelector<HTMLMetaElement>(selector)
  if (existing) return existing
  const element = create()
  document.head.appendChild(element)
  return element
}

function setMeta(attribute: 'name' | 'property', key: string, value: string | null) {
  const selector = `meta[${attribute}="${key}"]`
  const element = ensureMeta(selector, () => {
    const meta = document.createElement('meta')
    meta.setAttribute(attribute, key)
    return meta
  })
  if (value === null) {
    element.setAttribute('content', '')
  } else {
    element.setAttribute('content', value)
  }
}

function setCanonical(url: string) {
  const existing = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  const link = existing ?? document.createElement('link')
  if (!existing) {
    link.rel = 'canonical'
    document.head.appendChild(link)
  }
  link.href = url
}

/**
 * 页面级 SEO：
 * - 标题 / 描述 / Open Graph / Twitter / canonical
 * - 私有页面设置 noindex，避免被搜索引擎收录
 */
export function useSeo(options: () => SeoOptions) {
  const { t, locale } = useI18n()

  function apply() {
    const value = options()
    const siteName = t('app.name')
    const title = value.title ? `${value.title} · ${siteName}` : siteName
    const description = value.description ?? t('app.description')
    const origin = window.location.origin
    const url = value.path ? `${origin}${value.path.startsWith('/') ? value.path : `/${value.path}`}` : window.location.href

    document.title = title
    setMeta('name', 'description', description)
    setMeta('name', 'robots', value.noindex ? 'noindex, nofollow' : 'index, follow')
    setMeta('property', 'og:site_name', siteName)
    setMeta('property', 'og:title', title)
    setMeta('property', 'og:description', description)
    setMeta('property', 'og:type', value.type ?? 'website')
    setMeta('property', 'og:url', url)
    setMeta('property', 'og:locale', locale.value)
    if (value.image) setMeta('property', 'og:image', value.image)
    setMeta('name', 'twitter:card', value.image ? 'summary_large_image' : 'summary')
    setMeta('name', 'twitter:title', title)
    setMeta('name', 'twitter:description', description)
    setCanonical(url)
  }

  apply()
  const stopLocale = watch(locale, apply)
  onUnmounted(() => stopLocale())
  return { apply }
}
