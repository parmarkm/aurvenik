import type { FastifyInstance } from 'fastify'
import type { PurchaseInput } from '../shared/purchases'
import { staffActor } from './staff'
import type { purchaseStore } from './store/purchases'

export function registerPurchases(app: FastifyInstance, store: ReturnType<typeof purchaseStore>) {
  app.put<{ Body: PurchaseInput }>('/api/purchases', request =>
    store.receive(request.body, staffActor(request)))
}
