import { DirectoryError } from '../shared/directory'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { hasStaffPermission, type StaffIdentity } from '../shared/staff'
import { registerDirectory, staffSource, type DirectoryStore } from './directory'
import { registerAccess } from './staff-access'
import type { StaffAccount } from './staff-config'
import { mutationPermission } from './staff-policy'
import { createSessions, type Sessions } from './staff-sessions'

export type StaffOptions = { accounts: StaffAccount[]; secure: boolean }
const authenticated = new WeakMap<FastifyRequest, StaffIdentity>()

function identity(request: FastifyRequest) {
  const user = authenticated.get(request)
  if (!user) throw new DirectoryError('Sign in to continue.', 403)
  return user
}

export function staffActor(request: FastifyRequest) {
  return identity(request).username
}

export function staffRole(request: FastifyRequest) {
  return identity(request).role
}

function protectApi(app: FastifyInstance, sessions: Sessions) {
  app.addHook('onRequest', async (request, reply) => {
    const path = request.routeOptions.url ?? request.url.split('?')[0]
    if (!path.startsWith('/api/') && path !== '/api') return
    const session = sessions.matched(request)
    if (!session) return reply.code(401).send({ message: 'Sign in to continue.' })
    authenticated.set(request, session.user)
    const location = (request.params as { location?: string }).location
    const route = location === 'outlet' || location === 'bakery' ? path.replace(':location', location) : path
    const permission = mutationPermission(request.method, route)
    if (permission !== 'read' && !hasStaffPermission(session.user.role, permission)) {
      return reply.code(403).send({ message: 'Your role does not allow this action.' })
    }
  })
}

function recordDenials(app: FastifyInstance, directory: DirectoryStore) {
  app.addHook('onSend', async (request, reply, payload) => {
    const account = authenticated.get(request)
    const route = request.routeOptions.url
    if (reply.statusCode === 403 && account && route?.startsWith('/api/')) {
      await directory.access.denied(account, request.method, route)
    }
    return payload
  })
}

export function registerStaff(app: FastifyInstance, options?: StaffOptions, db?: DirectoryStore, secure = false) {
  const source = staffSource(options, db)
  const sessions = createSessions(options?.secure ?? secure)
  protectApi(app, sessions)
  if (source.managed) recordDenials(app, source.managed)
  registerAccess(app, source, sessions)
  registerDirectory(app, source, sessions.revokeUser)
  return source
}
