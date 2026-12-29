import { Hono } from 'hono'
import { featuredProjects } from '../src/data/projects'

type Bindings = {
  ASSETS: Fetcher
  DB: D1Database
}

const app = new Hono<{ Bindings: Bindings }>()

const schema = [
  `CREATE TABLE IF NOT EXISTS github_projects (
    full_name TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    html_url TEXT NOT NULL,
    stars INTEGER NOT NULL DEFAULT 0,
    forks INTEGER NOT NULL DEFAULT 0,
    language TEXT,
    license_spdx TEXT,
    license_name TEXT,
    created_at TEXT,
    pushed_at TEXT,
    first_seen_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS page_analytics_daily (
    visit_date TEXT NOT NULL,
    path TEXT NOT NULL,
    pageviews INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (visit_date, path)
  )`,
  `CREATE TABLE IF NOT EXISTS github_project_details (
    full_name TEXT PRIMARY KEY,
    readme_excerpt TEXT NOT NULL DEFAULT '',
    topics TEXT NOT NULL DEFAULT '[]',
    default_branch TEXT,
    FOREIGN KEY (full_name) REFERENCES github_projects(full_name) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS github_daily_picks (
    pick_date TEXT NOT NULL,
    full_name TEXT NOT NULL,
    rank INTEGER NOT NULL,
    picked_at TEXT NOT NULL,
    PRIMARY KEY (pick_date, full_name)
  )`,
]

async function ensureSchema(db: D1Database) {
  for (const statement of schema) await db.prepare(statement).run()
}

async function ensureAnalyticsSchema(db: D1Database) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS page_analytics_daily (
    visit_date TEXT NOT NULL,
    path TEXT NOT NULL,
    pageviews INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (visit_date, path)
  )`).run()
}

function dateString(date: Date) {
  // Keep API requests and the 09:00 China-time cron on the same calendar day.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}`
}

async function collectDaily(env: Bindings) {
  await ensureSchema(env.DB)
  const today = dateString(new Date())
  const current = await env.DB.prepare(
    'SELECT COUNT(*) AS count FROM github_daily_picks WHERE pick_date = ?',
  ).bind(today).first<{ count: number }>()
  const alreadyPicked = current?.count ?? 0
  if (alreadyPicked >= 10) return { date: today, count: alreadyPicked, added: 0, skipped: true }

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  const sinceText = dateString(since)
  const queries = [
    `https://api.github.com/search/repositories?q=stars:%3E100+pushed:%3E${sinceText}+fork:false&sort=stars&order=desc&per_page=100`,
    `https://api.github.com/search/repositories?q=stars:%3E50+created:%3E${sinceText}+fork:false&sort=stars&order=desc&per_page=100`,
  ]

  const knownRows = await env.DB.prepare('SELECT full_name FROM github_projects').all<{ full_name: string }>()
  const known = new Set((knownRows.results ?? []).map((row) => row.full_name.toLowerCase()))
  for (const project of featuredProjects) known.add(project.fullName.toLowerCase())

  const candidates = new Map<string, any>()
  for (const url of queries) {
    const response = await fetch(url, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'OpenSourceDiscovery/1.0' },
    })
    if (!response.ok) throw new Error(`GitHub search failed: ${response.status}`)
    const payload = await response.json() as { items?: any[] }
    for (const item of payload.items ?? []) {
      const fullName = String(item.full_name || '')
      const description = String(item.description || '').trim()
      if (!fullName || known.has(fullName.toLowerCase()) || item.fork || item.archived) continue
      if (description.length < 24 || Number(item.stargazers_count ?? 0) < 50) continue
      if (!item.default_branch || !item.html_url) continue
      candidates.set(fullName, item)
    }
    if (candidates.size >= 80) break
  }

  const selected: Array<{ item: any; readme: string }> = []
  let readmeChecks = 0
  for (const item of candidates.values()) {
    if (selected.length >= 10 - alreadyPicked || readmeChecks >= 35) break
    readmeChecks += 1
    const rawReadmeUrl = `https://raw.githubusercontent.com/${item.full_name}/${encodeURIComponent(item.default_branch)}/README.md`
    try {
      const readmeResponse = await fetch(rawReadmeUrl, {
        headers: { 'User-Agent': 'OpenSourceDiscovery/1.0' },
      })
      if (!readmeResponse.ok) continue
      const readme = (await readmeResponse.text()).replace(/\u0000/g, '').trim().slice(0, 6000)
      // README 必须有足够的实质内容，避免只有仓库名和一句简介的薄页面。
      if (readme.length < 240) continue
      selected.push({ item, readme })
    } catch {
      // 单个 README 不可用时跳过，不影响其余候选。
    }
  }

  const now = new Date().toISOString()
  let added = 0
  for (const { item, readme } of selected) {
    const fullName = String(item.full_name)
    const license = item.license ?? {}
    const topics = Array.isArray(item.topics) ? item.topics.slice(0, 12) : []
    await env.DB.prepare(`INSERT INTO github_projects
      (full_name, name, description, html_url, stars, forks, language, license_spdx, license_name, created_at, pushed_at, first_seen_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(full_name) DO UPDATE SET
        name = excluded.name, description = excluded.description, html_url = excluded.html_url,
        stars = excluded.stars, forks = excluded.forks, language = excluded.language,
        license_spdx = excluded.license_spdx, license_name = excluded.license_name,
        pushed_at = excluded.pushed_at, updated_at = excluded.updated_at`)
      .bind(
        fullName, item.name, item.description, item.html_url,
        item.stargazers_count ?? 0, item.forks_count ?? 0, item.language ?? '',
        license.spdx_id ?? null, license.name ?? null, item.created_at ?? null,
        item.pushed_at ?? null, now, now,
      ).run()
    await env.DB.prepare(`INSERT INTO github_project_details (full_name, readme_excerpt, topics, default_branch)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(full_name) DO UPDATE SET
        readme_excerpt = excluded.readme_excerpt, topics = excluded.topics, default_branch = excluded.default_branch`)
      .bind(fullName, readme, JSON.stringify(topics), item.default_branch).run()
    await env.DB.prepare('INSERT OR IGNORE INTO github_daily_picks (pick_date, full_name, rank, picked_at) VALUES (?, ?, ?, ?)')
      .bind(today, fullName, alreadyPicked + added + 1, now).run()
    known.add(fullName.toLowerCase())
    added += 1
  }

  return { date: today, count: alreadyPicked + added, added, skipped: false, candidates: candidates.size }
}

app.post('/api/analytics', async (c) => {
  try {
    const origin = c.req.header('Origin')
    const allowedOrigin = new URL(c.req.url).origin
    if (origin && origin !== allowedOrigin) return c.json({ ok: false }, 403)

    const userAgent = c.req.header('User-Agent') ?? ''
    if (/bot|crawler|spider|headless|preview/i.test(userAgent)) return c.body(null, 204)

    const body = await c.req.json<{ path?: string }>()
    const path = typeof body.path === 'string' ? body.path.slice(0, 180) : '/'
    if (!path.startsWith('/') || path.startsWith('//')) return c.json({ ok: false }, 400)

    await ensureAnalyticsSchema(c.env.DB)
    await c.env.DB.prepare(`INSERT INTO page_analytics_daily (visit_date, path, pageviews)
      VALUES (?, ?, 1)
      ON CONFLICT(visit_date, path) DO UPDATE SET pageviews = pageviews + 1`)
      .bind(dateString(new Date()), path,).run()
    return c.body(null, 204)
  } catch (error) {
    console.error('analytics write failed', error)
    return c.body(null, 204)
  }
})

app.get('/api/analytics/summary', async (c) => {
  try {
    await ensureAnalyticsSchema(c.env.DB)
    const rows = await c.env.DB.prepare(`SELECT visit_date, SUM(pageviews) AS pageviews
      FROM page_analytics_daily
      WHERE visit_date >= date('now', '-29 days')
      GROUP BY visit_date ORDER BY visit_date DESC`).all<{ visit_date: string; pageviews: number }>()
    const total = (rows.results ?? []).reduce((sum, row) => sum + row.pageviews, 0)
    const pages = await c.env.DB.prepare(`SELECT path, SUM(pageviews) AS pageviews
      FROM page_analytics_daily
      WHERE visit_date >= date('now', '-29 days')
      GROUP BY path ORDER BY pageviews DESC LIMIT 10`).all<{ path: string; pageviews: number }>()
    return c.json({ period: 'last_30_days', total_pageviews: total, daily: rows.results ?? [], top_pages: pages.results ?? [] })
  } catch (error) {
    console.error('analytics read failed', error)
    return c.json({ error: 'analytics_unavailable' }, 503)
  }
})

app.get('/api/health', (c) => c.json({ ok: true, service: 'open-source-discovery' }))

app.get('/api/daily', async (c) => {
  try {
    await ensureSchema(c.env.DB)
    const today = dateString(new Date())
    const count = await c.env.DB.prepare('SELECT COUNT(*) AS count FROM github_daily_picks WHERE pick_date = ?').bind(today).first<{ count: number }>()
    if ((count?.count ?? 0) < 10) await collectDaily(c.env)
    const result = await c.env.DB.prepare(`SELECT p.full_name, p.name, p.description, p.html_url, p.stars, p.language,
      p.license_spdx, p.license_name, p.pushed_at, d.pick_date, d.rank, x.readme_excerpt, x.topics
      FROM github_daily_picks d JOIN github_projects p ON p.full_name = d.full_name
      LEFT JOIN github_project_details x ON x.full_name = p.full_name
      WHERE d.pick_date = ? ORDER BY d.rank ASC LIMIT 10`).bind(today).all()
    return c.json({ date: today, items: result.results ?? [] })
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    console.error('daily projects error', detail)
    return c.json({
      date: dateString(new Date()),
      items: [],
      error: 'daily_collection_failed',
      detail: detail.slice(0, 240),
    }, 503)
  }
})


function escapeHtml(value: unknown) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]!)
}

async function renderProjectPage(c: any) {
  const owner = c.req.param('owner')
  const repo = c.req.param('repo')
  const fullName = `${owner}/${repo}`
  await ensureSchema(c.env.DB)
  const project = await c.env.DB.prepare('SELECT * FROM github_projects WHERE lower(full_name) = lower(?) LIMIT 1')
    .bind(fullName).first<any>()
  if (!project) return c.env.ASSETS.fetch(c.req.raw)

  const details = await c.env.DB.prepare('SELECT readme_excerpt, topics FROM github_project_details WHERE full_name = ? LIMIT 1')
    .bind(project.full_name).first<{ readme_excerpt: string; topics: string }>()
  const canonical = `https://no996noicu.com/projects/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/`
  if (!new URL(c.req.url).pathname.endsWith('/')) return c.redirect(canonical, 301)
  const title = `${project.name}：开源项目介绍、用途与 GitHub 地址 - 开源发现`
  const description = String(project.description || `了解 ${project.name} 开源项目的功能、技术信息和原始仓库。`).slice(0, 155)
  const topics = (() => { try { return JSON.parse(details?.topics || '[]') as string[] } catch { return [] } })()
  const readme = String(details?.readme_excerpt || '')
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'SoftwareSourceCode',
    name: project.name, description, codeRepository: project.html_url,
    programmingLanguage: project.language || undefined, license: project.license_spdx || undefined,
    url: canonical, dateCreated: project.created_at || undefined, dateModified: project.pushed_at || undefined,
  }).replace(/</g, '\\u003c')
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(canonical)}"><meta name="robots" content="index,follow">
<meta property="og:type" content="article"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${escapeHtml(canonical)}">
<script type="application/ld+json">${jsonLd}</script>
<style>body{font-family:system-ui,-apple-system,sans-serif;line-height:1.75;color:#20242b;margin:0;background:#f7f8fa}.wrap{max-width:900px;margin:0 auto;padding:36px 22px}.card{background:white;border:1px solid #e8ebef;border-radius:16px;padding:clamp(22px,5vw,48px)}h1{line-height:1.25;font-size:clamp(30px,5vw,44px)}h2{margin-top:34px;font-size:22px}.muted{color:#687385}.stats{display:flex;gap:22px;flex-wrap:wrap;padding:14px 0;border-block:1px solid #edf0f3}.tag{display:inline-block;background:#eef3f8;padding:3px 10px;border-radius:20px;margin:3px;font-size:13px}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f7f8fa;border-radius:10px;padding:18px;font:14px/1.7 ui-monospace,monospace;max-height:720px;overflow:auto}a{color:#1769aa}</style></head><body><main class="wrap"><p><a href="/">← 返回开源发现</a></p><article class="card">
<p class="muted">每日发现 · GitHub 开源项目</p><h1>${escapeHtml(project.name)}</h1><p class="muted">${escapeHtml(project.full_name)}</p>
<p>${escapeHtml(project.description)}</p>
<div class="stats"><span>★ ${Number(project.stars || 0).toLocaleString('en-US')} Stars</span><span>⑂ ${Number(project.forks || 0).toLocaleString('en-US')} Forks</span><span>语言：${escapeHtml(project.language || '未注明')}</span><span>许可证：${escapeHtml(project.license_spdx || project.license_name || '未核实')}</span></div>
<h2>项目能做什么</h2><p>${escapeHtml(project.description)} 以上为 GitHub 仓库维护者提供的项目简介；具体功能、部署要求和使用限制请以原仓库文档为准。</p>
<h2>技术标签</h2><p>${topics.length ? topics.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join('') : '<span class="muted">仓库未提供主题标签</span>'}</p>
<h2>项目活跃度</h2><p>创建时间：${escapeHtml(project.created_at || '未提供')}；最近更新：${escapeHtml(project.pushed_at || '未提供')}。当前 Stars 和 Forks 为采集时 GitHub 公开数据，可能随时间变化。</p>
<h2>原项目 README 摘录</h2><pre>${escapeHtml(readme || '原仓库未提供可读取的 README 摘录，请前往 GitHub 查看。')}</pre>
<h2>使用与许可说明</h2><p>许可证：${escapeHtml(project.license_spdx || project.license_name || '未核实')}。自动采集不代表本站对项目安全性、质量或商业授权作出保证。部署、商用或二次分发前，请阅读原仓库最新 LICENSE、README 和依赖许可。</p>
<p><a href="${escapeHtml(project.html_url)}" rel="nofollow noopener noreferrer">访问 GitHub 原始仓库 ↗</a></p>
</article><p class="muted">开源发现仅整理公开项目信息，项目代码、商标及相关权利归原作者所有。</p></main></body></html>`
  return c.html(html, 200, { 'Cache-Control': 'public, max-age=300, s-maxage=900' })
}

app.get('/projects/:owner/:repo', renderProjectPage)
app.get('/projects/:owner/:repo/', renderProjectPage)

app.get('/sitemap.xml', async (c) => {
  await ensureSchema(c.env.DB)
  const rows = await c.env.DB.prepare('SELECT full_name, updated_at FROM github_projects ORDER BY updated_at DESC LIMIT 49000')
    .all<{ full_name: string; updated_at: string }>()
  const urls = new Map<string, string>()
  urls.set('https://no996noicu.com/', new Date().toISOString().slice(0, 10))
  for (const project of featuredProjects) {
    urls.set(`https://no996noicu.com/projects/${project.fullName}/`, '')
  }
  for (const project of rows.results ?? []) {
    urls.set(`https://no996noicu.com/projects/${project.full_name}/`, String(project.updated_at || '').slice(0, 10))
  }
  const xmlEscape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...[...urls.entries()].map(([loc, lastmod]) => `<url><loc>${xmlEscape(loc)}</loc>${lastmod ? `<lastmod>${xmlEscape(lastmod)}</lastmod>` : ''}<changefreq>weekly</changefreq><priority>${loc === 'https://no996noicu.com/' ? '1.0' : '0.7'}</priority></url>`),
    '</urlset>',
  ].join('\n')
  return c.body(body, 200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300, s-maxage=900' })
})

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw))

export default {
  fetch: app.fetch,
  // wrangler.jsonc cron: 0 1 * * * UTC = 09:00 Asia/Shanghai.
  scheduled(_controller: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(collectDaily(env).catch((error) => console.error('scheduled collection failed', error)))
  },
}
