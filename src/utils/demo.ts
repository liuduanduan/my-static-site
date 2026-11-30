/**
 * 示例数据标识。
 * 平台示例资料统一由固定示例账号发布，前端据此展示"示例内容"标识，
 * 与真实用户内容区分；不做权限或业务状态的特殊处理。
 */
export const DEMO_AUTHOR_ID = 'demo-author-solve-one'

type AuthorLike = { id?: string | null } | null | undefined

export function isDemoAuthor(author: AuthorLike): boolean {
  return author?.id === DEMO_AUTHOR_ID
}

export function isDemoProblem(problem: { author?: AuthorLike } | null | undefined): boolean {
  return isDemoAuthor(problem?.author)
}

export function isDemoSolution(solution: { author?: AuthorLike } | null | undefined): boolean {
  return isDemoAuthor(solution?.author)
}
