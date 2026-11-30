import type { ProblemSort } from '@/api/problems'

export interface ProblemFilterState {
  q: string
  categoryId: string
  tagId: string
  status: string
  sort: ProblemSort
}
