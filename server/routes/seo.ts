import { Hono } from 'hono'
import type { ContextVariables, Env } from '../types/env'
import { insightArticles, insightCategories, insightTopics } from '../db/schema'
import { createDb } from '../db'
import { desc, isNull, eq, and } from 'drizzle-orm'

const seo = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

seo.get('/robots.txt', (c) => {
  const origin = c.env.APP_ORIGIN
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /admin/',
    'Disallow: /login',
    'Disallow: /register',
    'Disallow: /forgot-password',
    'Disallow: /reset-password',
    'Disallow: /verify-email',
    'Disallow: /settings',
    'Disallow: /notifications',
    'Disallow: /bookmarks',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n')
  return c.text(body, 200, { 'Content-Type': 'text/plain; charset=utf-8' })
})

seo.get('/sitemap.xml', async (c) => {
  const origin = c.env.APP_ORIGIN.replace(/\/$/, '')
  const db = createDb(c.env)

  // 1. 静态入口
  const staticEntries: Array<{ loc: string; priority: string; changefreq: string; lastmod?: string }> = [
    { loc: `${origin}/`, priority: '1.0', changefreq: 'hourly' },
    { loc: `${origin}/insight`, priority: '1.0', changefreq: 'hourly' },
    { loc: `${origin}/insight/topics`, priority: '0.8', changefreq: 'daily' },
    { loc: `${origin}/insight/search`, priority: '0.3', changefreq: 'weekly' },
    { loc: `${origin}/insight/about`, priority: '0.2', changefreq: 'monthly' },
    { loc: `${origin}/insight/editorial-policy`, priority: '0.2', changefreq: 'monthly' },
    { loc: `${origin}/insight/sources-policy`, priority: '0.2', changefreq: 'monthly' },
    { loc: `${origin}/insight/privacy`, priority: '0.2', changefreq: 'monthly' },
    { loc: `${origin}/insight/contact`, priority: '0.2', changefreq: 'monthly' },
  ]

  // 2. 已发布文章（AI INSIGHT 核心）
  const articles = await db
    .select({ slug: insightArticles.slug, lang: insightArticles.lang, updatedAt: insightArticles.updatedAt })
    .from(insightArticles)
    .where(and(eq(insightArticles.articleStatus, 'published'), isNull(insightArticles.deletedAt)))
    .orderBy(desc(insightArticles.updatedAt))
    .limit(3000)

  const articleEntries = articles.map((a) => ({
    loc: `${origin}/insight/articles/${a.lang}/${a.slug}`,
    lastmod: String(a.updatedAt).slice(0, 10),
    priority: '0.7',
    changefreq: 'daily',
  }))

  // 3. 已启用栏目
  const categories = await db
    .select({ slug: insightCategories.slug })
    .from(insightCategories)
    .limit(20)
  const categoryEntries = categories.flatMap((cat) => [
    { loc: `${origin}/insight/categories/${cat.slug}/zh-CN`, priority: '0.6', changefreq: 'daily' },
    { loc: `${origin}/insight/categories/${cat.slug}/en`, priority: '0.6', changefreq: 'daily' },
  ])

  // 4. 专题
  const topics = await db
    .select({ slug: insightTopics.slug })
    .from(insightTopics)
    .where(eq(insightTopics.status, 'active'))
    .limit(20)
  const topicEntries = topics.map((t) => ({
    loc: `${origin}/insight/topics/${t.slug}/zh-CN`, priority: '0.6', changefreq: 'weekly',
  }))

  type SitemapEntry = { loc: string; priority: string; changefreq: string; lastmod?: string }
  const all: SitemapEntry[] = [...staticEntries, ...articleEntries, ...categoryEntries, ...topicEntries]

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...all.map((e) =>
      `  <url>` +
      `<loc>${escapeXml(e.loc)}</loc>` +
      (e.lastmod ? `<lastmod>${escapeXml(e.lastmod)}</lastmod>` : '') +
      `<changefreq>${e.changefreq}</changefreq>` +
      `<priority>${e.priority}</priority>` +
      `</url>`,
    ),
    '</urlset>',
  ].join('\n')

  return c.body(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8' })
})

export default seo
