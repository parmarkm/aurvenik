import { randomBytes, randomUUID, scryptSync } from 'node:crypto'
import Fastify, { type FastifyInstance } from 'fastify'
import { buildApp } from '../server/app'

type Params = Parameters<typeof buildApp>
const username = 'fixture-owner'
const password = randomUUID()
const salt = randomBytes(16)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')

async function signIn(app: FastifyInstance) {
  const result = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
  if (result.statusCode !== 200) throw new Error('Test account could not sign in')
  return { cookie: String(result.headers['set-cookie']).split(';')[0], context: result.json().context }
}

// Tests outside the account suite use an isolated owner and the real authentication hooks.
// Never attach this fixture to a business database.
export function buildSignedInApp(store: Params[0], assistant?: Params[1], keys?: Params[2]) {
  const app = Fastify({ bodyLimit: 16 * 1024 })
  let pending: ReturnType<typeof signIn> | undefined
  app.addHook('onRequest', async request => {
    if (!request.url.startsWith('/api/') && request.url !== '/staff/session') return
    const session = await (pending ??= signIn(app))
    request.headers.cookie = session.cookie
    request.headers['x-aurvenik-session'] = session.context
  })
  return buildApp(store, assistant, keys, { secure: false, accounts: [{ username, role: 'admin', verifier }] }, false, app)
}
