import type { Services } from './ports'
import type { FastifyInstance } from 'fastify'
import { DirectoryError } from '../shared/directory'
import { measuredInventorySchema } from '../shared/inventory'
import { MaterialError } from '../shared/materials'
import { hasStaffPermission } from '../shared/staff'
import { staffActor, staffRole } from './staff'

export function registerInventory(app: FastifyInstance, store: Services['inventory']) {
  app.get('/api/inventory', () => store.read())
  app.put('/api/inventory', async request => {
    const parsed = measuredInventorySchema.safeParse(request.body)
    if (!parsed.success) throw new MaterialError('Check the material, quantity and reason for the report.', 400)
    const role = staffRole(request)
    if ('reportId' in parsed.data && !hasStaffPermission(role, 'reviewStock')) {
      throw new DirectoryError('The owner or executive chef must review inventory reports.', 403)
    }
    return store.save(parsed.data, staffActor(request))
  })
}
