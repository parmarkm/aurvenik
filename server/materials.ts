import type { FastifyInstance } from 'fastify'
import { MaterialError, materialReceiptSchema } from '../shared/materials'
import { staffActor } from './staff'
import type { materialsStore } from './store/materials'

export function registerMaterials(app: FastifyInstance, store: ReturnType<typeof materialsStore>) {
  app.get('/api/materials', async () => store.totals())
  app.put('/api/materials/receipts', async request => {
    const input = materialReceiptSchema.safeParse(request.body)
    if (!input.success) throw new MaterialError('Enter a material name and a positive whole quantity.', 400)
    return store.receive(input.data, staffActor(request))
  })
}
