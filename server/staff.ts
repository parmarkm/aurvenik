import { registerDirectory, staffSource, type DirectoryStore, type StaffSource } from './directory'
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

export function staffRole(request: FastifyRequest) {
  return authenticated.get(request)?.role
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
  function revokeUser(username: string) {
    for (const [id, session] of sessions) if (session.user.username === username) sessions.delete(id)
  }
  return { current, signIn, revokeUser, revoke: (request: FastifyRequest) => sessions.delete(token(request) ?? '') }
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

type Sessions = ReturnType<typeof createSessions>

function registerSignIn(app: FastifyInstance, source: StaffSource, sessions: Sessions, secure: boolean) {
  const attempt = allowAttempt()
  app.post('/staff/sign-in', async (request, reply) => {
    const input = credentialsSchema.safeParse(request.body)
    if (!input.success) return reply.code(400).send({ message: 'Enter a valid username and password.' })
    if (!attempt()) return reply.code(429).send({ message: 'Too many sign-in attempts. Try again in a minute.' })
    const account = await source.account(input.data.username)
    const valid = await checkPassword(input.data.password, account)
    const current = valid && account ? await source.account(account.username) : undefined
    if (!current || current.verifier !== account?.verifier || current.role !== account.role) {
      return reply.code(401).send({ message: 'Username or password is incorrect.' })
    }
    const user = { username: current.username, role: current.role }
    reply.header('Set-Cookie', cookie(sessions.signIn(request, user), duration / 1000, secure))
    return { required: true, user }
  })
}

function protectApi(app: FastifyInstance, source: StaffSource, sessions: Sessions) {
  app.addHook('onRequest', async (request, reply) => {
    const path = request.routeOptions.url ?? request.url.split('?')[0]
    if (!path.startsWith('/api/')) return
    const user = sessions.current(request)
    if (!user) {
      if (!await source.required()) return
      return reply.code(401).send({ message: 'Sign in to continue.' })
    }
    authenticated.set(request, user)
    const location = (request.params as { location?: string }).location
    const route = location === 'outlet' || location === 'bakery' ? path.replace(':location', location) : path
    const permission = mutationPermission(request.method, route)
    if (permission !== 'read' && !hasStaffPermission(user.role, permission)) {
      return reply.code(403).send({ message: 'Your role does not allow this action.' })
    }
  })
}

export function registerStaff(app: FastifyInstance, options?: StaffOptions, db?: DirectoryStore, secure = false) {
  const source = staffSource(options, db)
  const sessions = createSessions()
  const secureCookies = options?.secure ?? secure
  app.get('/staff/session', async request => ({ required: await source.required(), user: sessions.current(request) }))
  if (!options && !db) return source
  registerSignIn(app, source, sessions, secureCookies)
  app.post('/staff/sign-out', async (request, reply) => {
    sessions.revoke(request)
    return reply.header('Set-Cookie', cookie('', 0, secureCookies)).send({ required: await source.required() })
  })
  protectApi(app, source, sessions)
  registerDirectory(app, source, sessions.revokeUser)
  return source
}
