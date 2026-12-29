interface Env {
  DB: D1Database
}

type GitHubRepository = {
  full_name: string
  name: string
  description: string | null
  html_url: string
  stargazers_count: number
  forks_count: number
  language: string | null
  license: { spdx_id?: string | null; name?: string | null } | null
  created_at: string
  pushed_at: string
}

const schema = [
  `CREATE TABLE IF NOT EXISTS github_projects (
    full_name TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, html_url TEXT NOT NULL,
    stars INTEGER NOT NULL DEFAULT 0, forks INTEGER NOT NULL DEFAULT 0, language TEXT,
    license_spdx TEXT, license_name TEXT, created_at TEXT, pushed_at TEXT,
    first_seen_at TEXT NOT NULL, updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS github_daily_picks (
    pick_date TEXT NOT NULL, full_name TEXT NOT NULL, rank INTEGER NOT NULL, picked_at TEXT NOT NULL,
    PRIMARY KEY (pick_date, full_name)
  )`,
]

async function ensureSchema(db: D1Database) {
  for (const statement of schema) await db.prepare(statement).run()
}

async function collectDaily(db: D1Database, today: string) {
  const existing = await db.prepare('SELECT COUNT(*) AS count FROM github_daily_picks WHERE pick_date = ?').bind(today).first<{ count: number }>()
  if ((existing?.count ?? 0) >= 10) return

  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const queries = [
    `stars:%3E50+created:%3E${since}+fork:false`,
    `stars:%3E100+pushed:%3E${since}+fork:false`,
  ]
  const unique = new Map<string, GitHubRepository>()
  for (const query of queries) {
    const response = await fetch(`https://api.github.com/search/repositories?q=${query}&sort=stars&order=desc&per_page=50`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'OpenSourceDiscovery/1.0' },
    })
    if (!response.ok) throw new Error(`GitHub API returned ${response.status}`)
    const payload = await response.json() as { items?: GitHubRepository[] }
    for (const repo of payload.items ?? []) {
      if (repo.full_name && !unique.has(repo.full_name)) unique.set(repo.full_name, repo)
    }
    if (unique.size >= 10) break
  }

  const picked = [...unique.values()].slice(0, 10)
  const now = new Date().toISOString()
  for (let index = 0; index < picked.length; index += 1) {
    const repo = picked[index]
    await db.prepare(`INSERT INTO github_projects
      (full_name, name, description, html_url, stars, forks, language, license_spdx, license_name, created_at, pushed_at, first_seen_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(full_name) DO UPDATE SET name=excluded.name, description=excluded.description,
      html_url=excluded.html_url, stars=excluded.stars, forks=excluded.forks, language=excluded.language,
      license_spdx=excluded.license_spdx, license_name=excluded.license_name,
      pushed_at=excluded.pushed_at, updated_at=excluded.updated_at`)
      .bind(repo.full_name, repo.name, repo.description ?? '', repo.html_url, repo.stargazers_count ?? 0,
        repo.forks_count ?? 0, repo.language ?? '', repo.license?.spdx_id ?? null, repo.license?.name ?? null,
        repo.created_at, repo.pushed_at, now, now).run()
    await db.prepare('INSERT OR IGNORE INTO github_daily_picks (pick_date, full_name, rank, picked_at) VALUES (?, ?, ?, ?)')
      .bind(today, repo.full_name, index + 1, now).run()
  }
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const today = new Date().toISOString().slice(0, 10)
  try {
    await ensureSchema(env.DB)
    await collectDaily(env.DB, today)
    const result = await env.DB.prepare(`SELECT p.full_name, p.name, p.description, p.html_url, p.stars, p.language,
      p.license_spdx, p.license_name, p.pushed_at, d.pick_date, d.rank
      FROM github_daily_picks d JOIN github_projects p ON p.full_name = d.full_name
      WHERE d.pick_date = ? ORDER BY d.rank ASC LIMIT 10`).bind(today).all()
    return Response.json({ date: today, items: result.results ?? [] }, {
      headers: { 'Cache-Control': 'public, max-age=300' },
    })
  } catch (error) {
    console.error('daily projects error', error)
    return Response.json({ date: today, items: [], error: 'daily_collection_temporarily_unavailable' }, { status: 503 })
  }
}
