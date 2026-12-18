import type { FastifyInstance } from 'fastify'
import { DirectoryError } from '../shared/directory'
import { MaterialError } from '../shared/materials'
import { procurementSchema } from '../shared/procurement'
import { hasStaffPermission } from '../shared/staff'
import { staffActor, staffRole } from './staff'
import type { procurementStore } from './store/procurement'

export function registerProcurement(app: FastifyInstance, store: ReturnType<typeof procurementStore>) {
  app.get('/api/materials/procurement', () => store.read())
  app.put('/api/materials/procurement', { bodyLimit: 32 * 1024 }, async request => {
    const parsed = procurementSchema.safeParse(request.body)
    if (!parsed.success) throw new MaterialError('Check the purchase details, references, quantities and amounts.', 400)
    const input = parsed.data
    const elevated = input.action === 'supplier' || input.action === 'order' || input.action === 'close'
    if (elevated && !hasStaffPermission(staffRole(request), 'reviewStock')) {
      throw new DirectoryError('Only an Owner or Executive Chef can manage suppliers, issue POs or close records.', 403)
    }
    return store.save(input, staffActor(request))
  })
}
