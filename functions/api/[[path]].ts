import worker from '../../server/index'

type PagesEnv = {
  DB: D1Database
}

type PagesContext = {
  request: Request
  env: PagesEnv
  next: () => Promise<Response>
  waitUntil: (promise: Promise<unknown>) => void
}

/**
 * Reuse the existing Hono API implementation inside the current Cloudflare
 * Pages project. The Pages project must have a D1 binding named "DB".
 */
export const onRequest = async (context: PagesContext): Promise<Response> => {
  const env = {
    DB: context.env.DB,
    // API routes are handled by Hono. If a request falls through, let Pages
    // continue with its normal static-file / SPA routing.
    ASSETS: { fetch: (_request: Request) => context.next() },
  }

  return worker.fetch(context.request, env as never, context as never)
}
