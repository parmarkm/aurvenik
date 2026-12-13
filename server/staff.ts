import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { hasStaffPermission, type StaffIdentity } from '../shared/staff'
import { credentialsSchema, type StaffAccount } from './staff-config'
import { mutationPermission } from './staff-policy'

const derive = promisify(scrypt)
const dummy = '0'.repeat(32) + ':' + '0'.repeat(128)
const duration = 8 * 60 * 60 * 1000
const authenticated = new WeakMap<FastifyRequest, StaffIdentity>()

export function staffActor(request: FastifyRequest) {
  return authenticated.get(request)?.username ?? 'local-demo'
}

const cookieName = 'aurvenik_staff'

export type StaffOptions = { accounts: StaffAccount[]; secure: boolean }
type Session = { user: StaffIdentity; expires: number }

function token(request: FastifyRequest) {
  return request.headers.cookie?.split(/;\s*/).find(piece => piece.startsWith(cookieName + '='))?.slice(cookieName.length + 1)
}

function cookie(value: string, age: number, secure: boolean) {
  return cookieName + '=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age + (secure ? '; Secure' : '')
}

async function checkPassword(password: string, account?: StaffAccount) {
  const [salt, verifier] = (account?.verifier ?? dummy).split(':')
  const hash = await derive(password, Buffer.from(salt, 'hex'), 64) as Buffer
  return timingSafeEqual(hash, Buffer.from(verifier, 'hex')) && Boolean(account)
}

function createSessions() {
  const sessions = new Map<string, Session>()
  function current(request: FastifyRequest) {
    const id = token(request)
    const session = id && sessions.get(id)
    if (session && session.expires > Date.now()) return session.user
    if (id) sessions.delete(id)
  }
  function signIn(request: FastifyRequest, user: StaffIdentity) {
    for (const [id, session] of sessions) if (session.expires <= Date.now()) sessions.delete(id)
    const id = randomBytes(32).toString('hex')
    sessions.delete(token(request) ?? '')
    if (sessions.size >= 1024) sessions.delete(sessions.keys().next().value!)
    sessions.set(id, { user, expires: Date.now() + duration })
    return id
  }
  return { current, signIn, revoke: (request: FastifyRequest) => sessions.delete(token(request) ?? '') }
}

function allowAttempt() {
  let count = 0
  let resetAt = 0
  return () => {
    const now = Date.now()
    if (now >= resetAt) { count = 0; resetAt = now + 60_000 }
    return count++ < 20
  }
}

function registerSignIn(app: FastifyInstance, options: StaffOptions, sessions: ReturnType<typeof createSessions>) {
  const attempt = allowAttempt()
  const accounts = new Map(options.accounts.map(account => [account.username, account]))
  app.post('/staff/sign-in', async (request, reply) => {
    const input = credentialsSchema.safeParse(request.body)
    if (!input.success) return reply.code(400).send({ message: 'Enter a valid username and password.' })
    if (!attempt()) return reply.code(429).send({ message: 'Too many sign-in attempts. Try again in a minute.' })
    const account = accounts.get(input.data.username)
    if (!await checkPassword(input.data.password, account) || !account) {
      return reply.code(401).send({ message: 'Username or password is incorrect.' })
    }
    const user = { username: account.username, role: account.role }
    reply.header('Set-Cookie', cookie(sessions.signIn(request, user), duration / 1000, options.secure))
    return { required: true, user }
  })
}

export function registerStaff(app: FastifyInstance, options?: StaffOptions) {
  const sessions = createSessions()
  app.get('/staff/session', async request => ({ required: Boolean(options), user: sessions.current(request) }))
  if (!options) return
  registerSignIn(app, options, sessions)
  app.post('/staff/sign-out', async (request, reply) => {
    sessions.revoke(request)
    return reply.header('Set-Cookie', cookie('', 0, options.secure)).send({ required: true })
  })
  app.addHook('onRequest', async (request, reply) => {
    if (!request.url.startsWith('/api/')) return
    const user = sessions.current(request)
    if (!user) return reply.code(401).send({ message: 'Sign in to continue.' })
    authenticated.set(request, user)
    const permission = mutationPermission(request.method, request.url.split('?')[0])
    if (permission !== 'read' && !hasStaffPermission(user.role, permission)) {
      return reply.code(403).send({ message: 'Your role does not allow this action.' })
    }
  })
}
