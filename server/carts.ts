import type { FastifyInstance, FastifyRequest } from 'fastify'
import { staffActor, staffRole } from './staff'
import type { cartStore } from './store/carts'

function operator(request: FastifyRequest) {
  return { username: staffActor(request), admin: staffRole(request) === 'admin' }
}

export function registerCarts(app: FastifyInstance, carts: ReturnType<typeof cartStore>) {
  app.get('/api/carts', request => carts.list(operator(request)))
  app.post('/api/carts/recover', request => carts.recover(request.body, operator(request)))
  app.post('/api/carts/release', request => carts.release(request.body, operator(request)))
}
