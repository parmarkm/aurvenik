import type { Services } from './ports'
import type { FastifyInstance } from 'fastify'
import type { PurchaseInput } from '../shared/purchases'
import { staffActor } from './staff'

export function registerPurchases(app: FastifyInstance, store: Services['purchases']) {
  app.put<{ Body: PurchaseInput }>('/api/purchases', request =>
    store.receive(request.body, staffActor(request)))
}
