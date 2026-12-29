import { Hono } from 'hono'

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
  const existing = await env.DB.prepare('SELECT COUNT(*) AS count FROM github_daily_picks WHERE pick_date = ?').bind(today).first<{ count: number }>()
  if ((existing?.count ?? 0)  >= 10) return { date: today, count: existing?.count ?? 0, skipped: true }

  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)
  const sinceText = dateString(since)
  const queries = [
    `https://api.github.com/search/repositories?q=stars:%3E50+created:%3E${sinceText}+fork:false&sort=stars&order=desc&per_page=50`,
    `https://api.github.com/search/repositories?q=stars:%3E100+pushed:%3E${sinceText}+fork:false&sort=stars&order=desc&per_page=50`,
  ]

  const unique = new Map<string, any>()
  for (const url of queries) {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'OpenSourceDiscovery/1.0',
      },
    })
    if (!response.ok) throw new Error(`GitHub search failed: ${response.status}`)
    const payload = await response.json() as { items?: any[] }
    for (const item of (payload.items ?? []).filter((entry) => !entry.fork && !entry.archived)) {
      const fullName = String(item.full_name || '')
      if (fullName && !unique.has(fullName)) unique.set(fullName, item)
    }
    if (unique.size >= 10) break
  }
  const picked = [...unique.values()].slice(0, 10)
  const now = new Date().toISOString()

  for (let index = 0; index < picked.length; index += 1) {
    const item = picked[index]
    const license = item.license ?? {}
    await env.DB.prepare(`INSERT INTO github_projects
      (full_name, name, description, html_url, stars, forks, language, license_spdx, license_name, created_at, pushed_at, first_seen_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(full_name) DO UPDATE SET
        name = excluded.name, description = excluded.description, html_url = excluded.html_url,
        stars = excluded.stars, forks = excluded.forks, language = excluded.language,
        license_spdx = excluded.license_spdx, license_name = excluded.license_name,
        pushed_at = excluded.pushed_at, updated_at = excluded.updated_at`)
      .bind(
        item.full_name, item.name, item.description ?? '', item.html_url,
        item.stargazers_count ?? 0, item.forks_count ?? 0, item.language ?? '',
        license.spdx_id ?? null, license.name ?? null, item.created_at ?? null,
        item.pushed_at ?? null, now, now,
      ).run()

    await env.DB.prepare('INSERT OR IGNORE INTO github_daily_picks (pick_date, full_name, rank, picked_at) VALUES (?, ?, ?, ?)')
      .bind(today, item.full_name, index + 1, now).run()
  }

  return { date: today, count: picked.length, skipped: false }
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
      p.license_spdx, p.license_name, p.pushed_at, d.pick_date, d.rank
      FROM github_daily_picks d JOIN github_projects p ON p.full_name = d.full_name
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

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw))

export default {
  fetch: app.fetch,
  // wrangler.jsonc cron: 0 1 * * * UTC = 09:00 Asia/Shanghai.
  scheduled(_controller: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(collectDaily(env).catch((error) => console.error('scheduled collection failed', error)))
  },
}
