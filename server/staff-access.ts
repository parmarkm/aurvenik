import type { PreorderSettings } from './ports/preorders'
import type { WorkforceService } from './ports/workforce'
import { scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { StaffIdentity } from '../shared/staff'
import type { StaffSource } from './directory'
import { credentialsSchema, ownerSetupSchema, type StaffAccount } from './staff-config'
import type { Sessions } from './staff-sessions'

const derive = promisify(scrypt)
const dummy = '0'.repeat(32) + ':' + '0'.repeat(128)

async function checkPassword(password: string, account?: StaffAccount) {
  const [salt, verifier] = (account?.verifier ?? dummy).split(':')
  const hash = await derive(password, Buffer.from(salt, 'hex'), 64) as Buffer
  return timingSafeEqual(hash, Buffer.from(verifier, 'hex')) && Boolean(account)
}

function attempts() {
  let window = { count: 0, resetAt: 0 }
  return () => {
    const now = Date.now()
    if (now >= window.resetAt) window = { count: 0, resetAt: now + 60_000 }
    const current = window
    if (current.count >= 20) return
    current.count++
    return () => { current.count-- }
  }
}

async function permissions(user: StaffIdentity, settings?: PreorderSettings) {
  try {
    const preorders = await settings?.access(user)
    return preorders ? { preorders } : {}
  } catch {
    // Keep unrelated work available while the Owner restores a damaged policy.
    return { preorders: 'failed' as const }
  }
}

function authenticate(source: StaffSource, sessions: Sessions, service?: WorkforceService, settings?: PreorderSettings) {
  const attempt = attempts()
  return async (request: FastifyRequest, reply: FastifyReply, previous?: StaffIdentity) => {
    const input = credentialsSchema.safeParse(request.body)
    if (!input.success) return reply.code(400).send({ message: 'Enter a valid username and password.' })
    if (input.data.username === previous?.username) return reply.code(400).send({ message: 'Select a different account.' })
    const success = attempt()
    if (!success) return reply.code(429).send({ message: 'Too many sign-in attempts. Try again in a minute.' })
    const account = await source.account(input.data.username)
    const valid = await checkPassword(input.data.password, account)
    const scope = valid && account ? await service?.scope(account) : undefined
    if (previous && sessions.matched(request)?.user !== previous) return expired(reply)
    if (!valid || !account || scope?.blocked || (source.managed && !await source.managed.access.signIn(account, previous))) {
      return reply.code(previous ? 403 : 401).send({ message: 'Username or password is incorrect.' })
    }
    success()
    const user = { username: account.username, role: account.role }
    const grants = await permissions(user, settings)
    if (previous && sessions.matched(request)?.user !== previous) return expired(reply)
    return { ...sessions.signIn(request, reply, user), scope, ...grants }
  }
}

function expired(reply: FastifyReply) {
  return reply.code(401).send({ message: 'Sign in to continue.' })
}

function onCurrent(sessions: Sessions) {
  const changing = new WeakSet<StaffIdentity>()
  return async (request: FastifyRequest, reply: FastifyReply, work: (user: StaffIdentity) => Promise<unknown>) => {
    const user = sessions.matched(request)?.user
    if (!user) return expired(reply)
    if (changing.has(user)) return reply.code(409).send({ message: 'Account change in progress. Refresh and retry.' })
    changing.add(user)
    try { return await work(user) } finally { changing.delete(user) }
  }
}

function local(request: FastifyRequest) {
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.ip)
    && ['localhost', '127.0.0.1', '[::1]', '::1'].includes(request.hostname)
    && !request.headers.forwarded && !request.headers['x-forwarded-for']
}

function registerSetup(app: FastifyInstance, source: StaffSource, sessions: Sessions) {
  app.post('/staff/setup', async (request, reply) => {
    if (!local(request)) return reply.code(403).send({ message: 'Create the owner account on the counter computer.' })
    if (!source.managed) return reply.code(409).send({ message: 'Owner setup is unavailable. Sign in to continue.' })
    const input = ownerSetupSchema.safeParse(request.body)
    if (!input.success) return reply.code(400).send({ message: 'Check the owner username and password.' })
    const directory = await source.managed.setup(input.data)
    const { username, role } = directory.accounts[0]
    return sessions.signIn(request, reply, { username, role })
  })
}

function registerStatus(app: FastifyInstance, source: StaffSource, sessions: Sessions, service?: WorkforceService, settings?: PreorderSettings) {
  app.get('/staff/session', async request => {
    const current = sessions.current(request)
    if (current) {
      const scope = await service?.scope(current.user)
      const grants = await permissions(current.user, settings)
      if (scope?.blocked || sessions.current(request) !== current) return { required: true }
      return { required: true, user: current.user, context: current.context, scope, ...grants }
    }
    if (source.managed && !await source.required()) {
      return { required: true, setupRequired: true, ...(!local(request) && { setupLocalOnly: true }) }
    }
    return { required: true }
  })
  app.get('/staff/switch-options', async (request, reply) => {
    const session = sessions.matched(request)
    if (!session) return expired(reply)
    const { accounts } = await source.read()
    return accounts.filter(item => item.active && item.username !== session.user.username)
      .map(({ username, role }) => ({ username, role }))
  })
}

export function registerAccess(app: FastifyInstance, source: StaffSource, sessions: Sessions, service?: WorkforceService, settings?: PreorderSettings) {
  const login = authenticate(source, sessions, service, settings)
  const transition = onCurrent(sessions)
  registerStatus(app, source, sessions, service, settings)
  registerSetup(app, source, sessions)
  app.post('/staff/sign-in', async (request, reply) => {
    if (sessions.current(request)) return reply.code(409).send({ message: 'Already signed in. Use Switch account.' })
    return login(request, reply)
  })
  app.post('/staff/switch', (request, reply) => transition(request, reply, user => login(request, reply, user)))
  app.post('/staff/sign-out', (request, reply) => transition(request, reply, async user => {
    await source.managed?.access.signOut(user)
    return sessions.signOut(request, reply)
  }))
}
