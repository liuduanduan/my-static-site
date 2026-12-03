/**
 * AI INSIGHT 1.0 — SEO Utilities
 *
 * Slug / canonical / hreflang / JSON-LD / sitemap / RSS
 */

import { createDb } from '../../db'
import type { Env } from '../../types/env'
import { slugifyTitle } from './articles'

// ============ Slug / Canonical ============

export function generateSlug(title: string): string {
  return slugifyTitle(title)
}

export function buildCanonicalUrl(env: Env, lang: 'zh-CN' | 'en', slug: string): string {
  const langPrefix = lang === 'zh-CN' ? '' : '/en'
  return `${env.APP_ORIGIN.replace(/\/$/, '')}${langPrefix}/insight/articles/${slug}`
}

export function buildArticleUrl(env: Env, lang: 'zh-CN' | 'en', slug: string): string {
  return buildCanonicalUrl(env, lang, slug)
}

// ============ Hreflang ============

export async function buildHreflangMap(
  env: Env,
  canonicalId: string,
): Promise<Record<string, string>> {
  // 等 schema 就绪后，根据 canonicalId 拉取所有 lang 版本
  const origin = env.APP_ORIGIN.replace(/\/$/, '')
  void canonicalId

  return {
    'zh-CN': `${origin}/insight/articles/zh-cn-placeholder`,
    'en': `${origin}/insight/articles/en-placeholder`,
    'x-default': `${origin}/insight/articles/en-placeholder`,
  }
}

// ============ JSON-LD ============

interface ArticleForJsonLd {
  title: string
  summary?: string | null
  bodyHtml?: string | null
  coverImage?: string | null
  authorName?: string
  publishedAt?: string | null
  updatedAt?: string | null
  lang?: string
  slug?: string
}

export function buildArticleJsonLd(
  article: ArticleForJsonLd,
  lang: 'zh-CN' | 'en',
  url: string,
): Record<string, unknown> {
  const isNews = article.updatedAt && article.publishedAt
  const type = isNews ? 'NewsArticle' : 'Article'

  return {
    '@context': 'https://schema.org',
    '@type': type,
    headline: article.title,
    description: article.summary ?? '',
    image: article.coverImage ? [article.coverImage] : undefined,
    author: article.authorName
      ? { '@type': 'Person', name: article.authorName }
      : undefined,
    datePublished: article.publishedAt ?? undefined,
    dateModified: article.updatedAt ?? undefined,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    inLanguage: lang,
  }
}

export function buildBreadcrumbListJsonLd(
  items: Array<{ name: string; url?: string }>,
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: it.name,
      item: it.url ? { '@type': 'WebPage', '@id': it.url, name: it.name } : undefined,
    })),
  }
}

export function buildHomeJsonLd(
  env: Env,
): Record<string, unknown>[] {
  const origin = env.APP_ORIGIN.replace(/\/$/, '')
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: env.APP_NAME,
      url: origin,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: env.APP_NAME,
      url: origin,
    },
  ]
}

// ============ Sitemap ============

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function generateSitemapUrl(lang: string, slug: string): string {
  return `/insight/articles/${lang === 'zh-CN' ? '' : lang.toLowerCase() + '/'}${slug}`
}

export async function generateArticleSitemap(
  env: Env,
  lang: 'zh-CN' | 'en',
): Promise<string> {
  const db = createDb(env)
  const origin = env.APP_ORIGIN.replace(/\/$/, '')
  void db; void lang

  // 等 schema 就绪后查询所有 published article
  const urls: Array<{ url: string; lastmod?: string }> = []

  const xml = urls
    .map((u) => {
      const lastmod = u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ''
      return `  <url>\n    <loc>${escapeXml(origin + u.url)}</loc>${lastmod}\n  </url>`
    })
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xml}\n</urlset>`
}

export async function generateMainSitemap(env: Env): Promise<string> {
  const origin = env.APP_ORIGIN.replace(/\/$/, '')
  const now = new Date().toISOString()

  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <sitemap>\n    <loc>${origin}/api/insight/sitemap/articles-zh-cn.xml</loc>\n    <lastmod>${now}</lastmod>\n  </sitemap>\n  <sitemap>\n    <loc>${origin}/api/insight/sitemap/articles-en.xml</loc>\n    <lastmod>${now}</lastmod>\n  </sitemap>\n</sitemapindex>`
}

// ============ RSS ============

export async function generateRss(
  env: Env,
  categoryId?: string,
  lang: 'zh-CN' | 'en' = 'zh-CN',
): Promise<string> {
  const db = createDb(env)
  const origin = env.APP_ORIGIN.replace(/\/$/, '')
  void db; void lang, categoryId

  // 等 schema 就绪后查询最新 published articles
  const items: Array<{ title: string; description: string; url: string; pubDate?: string }> = []

  const rssItems = items
    .map((it) => {
      const pubDate = it.pubDate ? `\n    <pubDate>${it.pubDate}</pubDate>` : ''
      return `  <item>\n    <title>${escapeXml(it.title)}</title>\n    <description>${escapeXml(it.description)}</description>\n    <link>${escapeXml(it.url)}</link>${pubDate}\n  </item>`
    })
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n  <title>${escapeXml(env.APP_NAME)} — AI Insight ${lang}</title>\n  <link>${escapeXml(origin)}</link>\n  <description>${escapeXml(env.APP_NAME)} RSS feed</description>\n  <atom:link href="${escapeXml(origin)}/api/insight/rss${categoryId ? `?category=${categoryId}` : ''}" rel="self" type="application/rss+xml" />\n${rssItems}\n</channel>\n</rss>`
}
