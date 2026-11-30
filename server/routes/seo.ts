import { Hono } from 'hono'
import type { ContextVariables, Env } from '../types/env'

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
    'Disallow: /settings',
    'Disallow: /notifications',
    'Disallow: /bookmarks',
    'Disallow: /my/',
    'Disallow: /ask',
    'Disallow: /admin',
    'Disallow: /reset-password',
    'Disallow: /verify-email',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n')
  return c.text(body, 200, { 'Content-Type': 'text/plain; charset=utf-8' })
})

seo.get('/sitemap.xml', async (c) => {
  const origin = c.env.APP_ORIGIN
  const rows = await c.env.DB.prepare(`
    SELECT id, updated_at FROM problems
    WHERE deleted_at IS NULL AND status <> 'unresolved'
    ORDER BY updated_at DESC LIMIT 5000
  `).all<{ id: string; updated_at: string }>()

  const staticUrls = ['/', '/problems', '/contributors']
  const urls = [
    ...staticUrls.map((path) => ({
      loc: `${origin}${path}`,
      lastmod: new Date().toISOString().slice(0, 10),
    })),
    ...(rows.results ?? []).map((row) => ({
      loc: `${origin}/problems/${row.id}`,
      lastmod: String(row.updated_at).slice(0, 10),
    })),
  ]

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((url) =>
      `  <url><loc>${escapeXml(url.loc)}</loc><lastmod>${url.lastmod}</lastmod></url>`,
    ),
    '</urlset>',
  ].join('\n')

  return c.body(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8' })
})

export default seo
