import { ApiError } from '@/api/client'

const codes: Record<string, string> = {
  SOLUTION_NOT_FOUND: 'solutions.errors.notFound',
  PROBLEM_NOT_FOUND: 'solutions.errors.notFound',
  PROBLEM_DELETED: 'solutions.errors.problemDeleted',
  SOLUTION_DELETED: 'solutions.errors.solutionDeleted',
  COMMENT_NOT_FOUND: 'solutions.errors.notFound',
  COMMENT_DELETED: 'solutions.errors.commentDeleted',
  VERIFICATION_NOT_FOUND: 'solutions.errors.notFound',
  FORBIDDEN: 'solutions.errors.forbidden',
  SELF_VOTE_DENIED: 'solutions.errors.selfVote',
  SOLUTION_ACCEPTED: 'solutions.errors.solutionAccepted',
  SOLUTION_VERIFIED: 'solutions.errors.solutionVerified',
  SOLUTION_ALREADY_ACCEPTED: 'solutions.errors.alreadyAccepted',
  PROBLEM_ALREADY_SOLVED: 'solutions.errors.problemSolved',
  VERIFICATION_SELF: 'solutions.errors.verificationSelf',
  VERIFICATION_PROBLEM_AUTHOR: 'solutions.errors.verificationProblemAuthor',
  VERIFICATION_EXISTS: 'solutions.errors.verificationExists',
  VERIFICATION_ALREADY_REVIEWED: 'solutions.errors.alreadyReviewed',
  VERSION_CONFLICT: 'solutions.errors.conflict',
  VALIDATION_ERROR: 'solutions.errors.validation',
}

export function solutionErrorKey(error: unknown): string {
  if (error instanceof ApiError) return codes[error.code] ?? 'solutions.errors.generic'
  return 'solutions.errors.generic'
}
