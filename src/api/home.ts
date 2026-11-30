import { request } from './client'

export interface HomeProblemCard {
  id: string
  title: string
  status: string
  category: string | null
  votes: number
  solutions: number
}

export interface HomeSolutionCard {
  id: string
  title: string
  status: string
  problemId: string
  problemTitle: string
  authorUsername: string
}

export interface HomeContributorCard {
  rank: number
  username: string
  displayName: string
  avatarUrl: string | null
  total: number
}

export interface HomeOverview {
  stats: {
    solvedProblems: number
    contributors: number
    verifiedSolutions: number
    countries: number
    totalProblems: number
    totalSolutions: number
  }
  trending: HomeProblemCard[]
  unresolved: HomeProblemCard[]
  latestSolutions: HomeSolutionCard[]
  topContributors: HomeContributorCard[]
}

export function fetchHomeOverview(): Promise<HomeOverview> {
  return request<HomeOverview>('/api/home')
}
