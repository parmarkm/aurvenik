import type { FastifyInstance } from 'fastify'
import { activityQuery } from '../shared/activity'
import { staffActor, staffRole } from './staff'
import { asOperator } from './store/activity/context'
import type { activityStore } from './store/activity'

export function registerActivity(app: FastifyInstance, history: ReturnType<typeof activityStore>) {
  app.addHook('preHandler', (request, _reply, done) => {
    // Authentication events supply the identity verified inside the handler.
    if (!request.routeOptions.url?.startsWith('/api/')) return done()
    asOperator(staffActor(request), done)
  })
  app.get('/api/activity', async (request, reply) => {
    if (staffRole(request) !== 'admin') return reply.code(403).send({ message: 'Sign in as an administrator to view activity.' })
    const input = activityQuery.safeParse(request.query)
    if (!input.success) return reply.code(400).send({ message: 'Check the search term or refresh the activity log.' })
    return history.read(input.data)
  })
}
