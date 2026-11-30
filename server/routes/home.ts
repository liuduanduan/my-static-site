import { Hono } from 'hono'
import { getHomeOverview } from '../services/home'
import type { ContextVariables, Env } from '../types/env'

const home = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

home.get('/', async (c) => c.json(await getHomeOverview(c.env)))

export default home
