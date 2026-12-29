import worker from '../../server/index'

type PagesEnv = { DB: D1Database }
type PagesContext = { request: Request; env: PagesEnv; next: () => Promise<Response>; waitUntil: (promise: Promise<unknown>) => void }

export const onRequest = async (context: PagesContext): Promise<Response> => {
  const env = { DB: context.env.DB, ASSETS: { fetch: (_request: Request) => context.next() } }
  return worker.fetch(context.request, env as never, context as never)
}
