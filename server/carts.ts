import type { Services } from './ports'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { staffActor, staffRole } from './staff'

function operator(request: FastifyRequest) {
  return { username: staffActor(request), admin: staffRole(request) === 'admin' }
}

export function registerCarts(app: FastifyInstance, carts: Services['carts']) {
  app.post('/api/carts/claim', request => carts.claim(request.body, staffActor(request)))
  app.post('/api/carts/unclaim', request => carts.unclaim(request.body, staffActor(request)))
  app.get('/api/carts', request => carts.list(operator(request)))
  app.post('/api/carts/recover', request => carts.recover(request.body, operator(request)))
  app.post('/api/carts/release', request => carts.release(request.body, operator(request)))
}
