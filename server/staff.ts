import type { PreorderSettings } from './ports/preorders'
import type { WorkforceService } from './ports/workforce'
import { registerWorkforce } from './workforce'
import { asApproval, withSessionCheck } from './operator'
import { checkAssignment, siteDuty } from './staffScope'
import { remember, signedIn } from './staffIdentity'
export { staffActor, staffRole } from './staffIdentity'
import type { FastifyInstance } from 'fastify'
import { hasStaffPermission } from '../shared/staff'
import { registerDirectory, staffSource, type DirectoryStore } from './directory'
import { registerAccess } from './staff-access'
import type { StaffAccount } from './staff-config'
import { mutationPermission } from './staff-policy'
import { createSessions, type Sessions } from './staff-sessions'

export type StaffOptions = { accounts: StaffAccount[]; secure: boolean }
function protectApi(app: FastifyInstance, sessions: Sessions, service?: WorkforceService, settings?: PreorderSettings) {
  app.addHook('onRequest', async (request, reply) => {
    const path = request.routeOptions.url ?? request.url.split('?')[0]
    if (!path.startsWith('/api/') && path !== '/api') return
    const session = sessions.matched(request)
    if (!session) return reply.code(401).send({ message: 'Sign in to continue.' })
    if (path === '/api/checkout/member-setup' && !service) {
      return reply.code(403).send({ message: 'Membership setup requires a managed staff account.' })
    }
    remember(request, session.user, () => sessions.matched(request) === session)
    const reviewer = await checkAssignment(request, session.user, service)
    if (sessions.matched(request) !== session) return reply.code(401).send({ message: 'Sign in to continue.' })
    if (reviewer) return
    const location = (request.params as { location?: string }).location
    const route = location === 'outlet' || location === 'bakery' ? path.replace(':location', location) : path
    // Only the named PAY routes may replace their pre-activation transport guard.
    // Their stores repeat the decision with the actual booking in the write transaction.
    if (settings && ['/api/preorder-advances', '/api/preorder-advances/preview', '/api/preorder-refunds/record'].includes(route)) {
      const access = await settings.access(session.user)
      if (access) {
        if (!access.actions.includes(route.endsWith('/record') ? 'record' : 'advance')) {
          return reply.code(403).send({ message: 'Pre-order permission required.' })
        }
        return
      }
    }
    const permission = mutationPermission(request.method, route)
    if (permission !== 'read' && !hasStaffPermission(session.user.role, permission)) {
      return reply.code(403).send({ message: 'Your role does not allow this action.' })
    }
  })
}

function protectApprovals(app: FastifyInstance, sessions: Sessions) {
  app.addHook('preHandler', (request, _reply, next) => {
    const path = request.routeOptions.url
    const duty = path === '/api/materials/settlements' ? 'settlement'
      : path === '/api/staff/employees' ? 'employee' : siteDuty(request)
    const user = signedIn(request)
    if (!user) return next()
    const current = () => sessions.matched(request)?.user === user
    const customer = path === '/api/customers' || path?.startsWith('/api/customers/')
    if (path === '/api/settings/otp' || path?.startsWith('/api/settings/payments') || path === '/api/settings/upi-sandbox' || path === '/api/checkout/validate' || path === '/api/checkout/total' || path === '/api/company/demand-drafts' ||
        path?.startsWith('/api/company/billing')) {
      return withSessionCheck(current, next)
    }
    if (path?.startsWith('/api/sale-returns') || path?.startsWith('/api/pickups') || path === '/api/settings/preorders' || path === '/api/settings/preorders/review' ||
        path === '/api/checkout/member-setup' || path === '/api/checkout/member' || path === '/api/checkout/member-discount' ||
        customer || path?.startsWith('/api/holds/') || path?.startsWith('/api/preorder-advances') || path?.startsWith('/api/preorder-refunds') ||
        path?.startsWith('/api/upi-sandbox') || path === '/api/checkout' || path === '/api/company/payables' || path?.startsWith('/api/studio')) {
      return withSessionCheck(current, next)
    }
    if (!duty) return next()
    const number = (request.body as { number?: number } | null)?.number
    asApproval({ user, duty, current, number }, next)
  })
}

function recordDenials(app: FastifyInstance, directory: DirectoryStore) {
  app.addHook('onSend', async (request, reply, payload) => {
    const account = signedIn(request)
    const route = request.routeOptions.url
    if (reply.statusCode === 403 && account && route?.startsWith('/api/')) {
      await asApproval(undefined, () => directory.access.denied(account, request.method, route))
    }
    return payload
  })
}

export function registerStaff(
  app: FastifyInstance, options?: StaffOptions, db?: DirectoryStore, secure = false, workforce?: WorkforceService,
  settings?: PreorderSettings,
) {
  const source = staffSource(options, db)
  const sessions = createSessions(options?.secure ?? secure)
  const service = source.managed ? workforce : undefined
  protectApi(app, sessions, service, settings)
  if (service) {
    protectApprovals(app, sessions)
    registerWorkforce(app, service, sessions.revokeUser)
  }
  if (source.managed) recordDenials(app, source.managed)
  registerAccess(app, source, sessions, service, settings)
  registerDirectory(app, source, sessions.revokeUser)
  return source
}
