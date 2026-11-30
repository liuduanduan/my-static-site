import type { Env } from '../types/env'
import { contributionLeaderboard } from './contributions'

interface CountRow {
  solved_problems: number
  contributors: number
  verified_solutions: number
  countries: number
  total_problems: number
  total_solutions: number
}

interface ProblemRow {
  id: string
  title: string
  status: string
  category_name: string | null
  votes: number
  solutions: number
}

interface SolutionRow {
  id: string
  title: string | null
  status: string
  problem_id: string
  problem_title: string
  author_username: string
}

/**
 * 首页聚合数据：全部来自真实数据库，不使用任何占位或虚构内容。
 * 未登录可访问，仅返回公开聚合信息。
 */
export async function getHomeOverview(env: Env) {
  const [counts, trending, unresolved, latestSolutions, leaderboard] = await Promise.all([
    env.DB.prepare(`
      SELECT
        (SELECT COUNT(*) FROM problems WHERE deleted_at IS NULL AND status = 'solved') AS solved_problems,
        (SELECT COUNT(DISTINCT user_id) FROM contribution_events) AS contributors,
        (SELECT COUNT(*) FROM solutions WHERE deleted_at IS NULL AND status = 'verified') AS verified_solutions,
        (SELECT COUNT(DISTINCT location) FROM users
          WHERE deleted_at IS NULL AND status = 'active'
            AND location IS NOT NULL AND trim(location) <> '') AS countries,
        (SELECT COUNT(*) FROM problems WHERE deleted_at IS NULL) AS total_problems,
        (SELECT COUNT(*) FROM solutions WHERE deleted_at IS NULL) AS total_solutions
    `).first<CountRow>(),
    env.DB.prepare(`
      SELECT p.id, p.title, p.status, c.name AS category_name,
        COALESCE((SELECT SUM(v.value) FROM votes v
          WHERE v.target_type = 'problem' AND v.target_id = p.id), 0) AS votes,
        (SELECT COUNT(*) FROM solutions s
          WHERE s.problem_id = p.id AND s.deleted_at IS NULL) AS solutions
      FROM problems p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.deleted_at IS NULL
      ORDER BY votes DESC, p.created_at DESC
      LIMIT 3
    `).all<ProblemRow>(),
    env.DB.prepare(`
      SELECT p.id, p.title, p.status, c.name AS category_name,
        COALESCE((SELECT SUM(v.value) FROM votes v
          WHERE v.target_type = 'problem' AND v.target_id = p.id), 0) AS votes,
        0 AS solutions
      FROM problems p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.deleted_at IS NULL
        AND p.status IN ('open', 'in_progress')
        AND NOT EXISTS (
          SELECT 1 FROM solutions s
          WHERE s.problem_id = p.id AND s.deleted_at IS NULL
        )
      ORDER BY p.created_at DESC
      LIMIT 3
    `).all<ProblemRow>(),
    env.DB.prepare(`
      SELECT s.id, COALESCE(s.title, substr(s.body, 1, 80)) AS title, s.status,
        p.id AS problem_id, p.title AS problem_title, u.username AS author_username
      FROM solutions s
      JOIN problems p ON p.id = s.problem_id
      JOIN users u ON u.id = s.author_id
      WHERE s.deleted_at IS NULL AND p.deleted_at IS NULL
      ORDER BY s.created_at DESC
      LIMIT 3
    `).all<SolutionRow>(),
    contributionLeaderboard(env, { period: 'all', limit: 4 }),
  ])

  const toProblem = (row: ProblemRow) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    category: row.category_name,
    votes: Number(row.votes ?? 0),
    solutions: Number(row.solutions ?? 0),
  })

  return {
    stats: {
      solvedProblems: Number(counts?.solved_problems ?? 0),
      contributors: Number(counts?.contributors ?? 0),
      verifiedSolutions: Number(counts?.verified_solutions ?? 0),
      countries: Number(counts?.countries ?? 0),
      totalProblems: Number(counts?.total_problems ?? 0),
      totalSolutions: Number(counts?.total_solutions ?? 0),
    },
    trending: (trending.results ?? []).map(toProblem),
    unresolved: (unresolved.results ?? []).map(toProblem),
    latestSolutions: (latestSolutions.results ?? []).map((row) => ({
      id: row.id,
      title: row.title ?? '',
      status: row.status,
      problemId: row.problem_id,
      problemTitle: row.problem_title,
      authorUsername: row.author_username,
    })),
    topContributors: leaderboard.items.map((item) => ({
      rank: item.rank,
      username: item.user.username,
      displayName: item.user.displayName,
      avatarUrl: item.user.avatarUrl,
      total: item.total,
    })),
  }
}
