import { randomBytes, randomUUID } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { StaffIdentity } from '../shared/staff'

const cookieName = 'aurvenik_staff'
const duration = 8 * 60 * 60 * 1000
type Session = { user: StaffIdentity; context: string; expires: number }

function token(request: FastifyRequest) {
  return request.headers.cookie?.split(/;\s*/).find(piece => piece.startsWith(cookieName + '='))?.slice(cookieName.length + 1)
}

function cookie(value: string, age: number, secure: boolean) {
  return cookieName + '=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age + (secure ? '; Secure' : '')
}

// The public context identifies the tab's session. Only the HttpOnly cookie authenticates it.
function matchesContext(request: FastifyRequest, session: Session) {
  const context = request.headers['x-aurvenik-session']
  if (context !== undefined) return context === session.context
  return !request.headers['sec-fetch-mode'] || request.method === 'GET' || request.method === 'HEAD'
}

export function createSessions(secure: boolean) {
  const sessions = new Map<string, Session>()
  const revoke = (request: FastifyRequest) => sessions.delete(token(request) ?? '')
  function current(request: FastifyRequest) {
    const id = token(request)
    const session = id && sessions.get(id)
    if (session && session.expires > Date.now()) return session
    if (id) sessions.delete(id)
  }
  function matched(request: FastifyRequest) {
    const session = current(request)
    if (session && matchesContext(request, session)) return session
  }
  function revokeUser(username: string) {
    for (const [id, session] of sessions) if (session.user.username === username) sessions.delete(id)
  }
  function signOut(request: FastifyRequest, reply: FastifyReply) {
    revoke(request)
    return reply.header('Set-Cookie', cookie('', 0, secure)).send({ required: true })
  }
  return { current, matched, signIn: issueSession(sessions, secure), signOut, revokeUser }
}

function issueSession(sessions: Map<string, Session>, secure: boolean) {
  return (request: FastifyRequest, reply: FastifyReply, user: StaffIdentity) => {
    for (const [id, session] of sessions) if (session.expires <= Date.now()) sessions.delete(id)
    const id = randomBytes(32).toString('hex')
    const context = randomUUID()
    sessions.delete(token(request) ?? '')
    if (sessions.size >= 1024) sessions.delete(sessions.keys().next().value!)
    sessions.set(id, { user, context, expires: Date.now() + duration })
    reply.header('Set-Cookie', cookie(id, duration / 1000, secure))
    return { required: true, user, context }
  }
}

export type Sessions = ReturnType<typeof createSessions>
