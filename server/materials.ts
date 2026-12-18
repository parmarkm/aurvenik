import { z } from 'zod'
import type { openStore } from './store'
import { newMaterialSchema } from '../shared/materialCatalog'
import { materialProfileSchema } from '../shared/materialProfile'
import { billInputSchema } from '../shared/materialBills'
import { materialIssueSchema } from '../shared/materialIssue'
import type { FastifyInstance } from 'fastify'
import { MaterialError, materialReceiptSchema } from '../shared/materials'
import { settlementInputSchema } from '../shared/materialSettlement'
import { DirectoryError } from '../shared/directory'
import { staffActor, staffRole } from './staff'
import type { materialsStore } from './store/materials'

export function registerMaterials(app: FastifyInstance, store: ReturnType<typeof materialsStore>) {
  app.get('/api/materials', async () => store.totals())
  app.put('/api/materials/receipts', async request => {
    const input = materialReceiptSchema.safeParse(request.body)
    if (!input.success) throw new MaterialError('Enter a material name and a positive whole quantity.', 400)
    return store.receive(input.data, staffActor(request))
  })
}

type Book = Partial<Pick<Awaited<ReturnType<typeof openStore>>,
  'materialIssues' | 'materialSettlements' | 'materialCatalog' | 'materialBills' | 'materialTrace' | 'materialBook'>>

function registerIssues(app: FastifyInstance, issues: NonNullable<Book['materialIssues']>) {
  app.put('/api/materials/issues', async request => {
    const data = materialIssueSchema.safeParse(request.body)
    if (!data.success) throw new MaterialError('Choose a material, whole quantity and reason for this issue.', 400)
    return issues.save(data.data, staffActor(request))
  })
}

function registerCatalog(app: FastifyInstance, materialCatalog: NonNullable<Book['materialCatalog']>) {
  app.put('/api/materials/profile', async request => {
    const data = materialProfileSchema.safeParse(request.body)
    if (!data.success) throw new MaterialError('Check the material codes and reorder level.', 400)
    return materialCatalog.update(data.data, staffActor(request))
  })
  app.get('/api/materials/catalog', () => materialCatalog.read())
  app.put('/api/materials/catalog', async request => {
    const data = newMaterialSchema.safeParse(request.body)
    if (!data.success) throw new MaterialError('Check material name, category and codes.', 400)
    return materialCatalog.add(data.data, staffActor(request))
  })
}

function registerSettlements(app: FastifyInstance, settlements: NonNullable<Book['materialSettlements']>) {
  app.get('/api/materials/settlements', () => settlements.read())
  app.put('/api/materials/settlements', async request => {
    const data = settlementInputSchema.safeParse(request.body)
    if (!data.success) throw new MaterialError('Check the supplier reference, date, amount and return details.', 400)
    if (data.data.action !== 'return' && staffRole(request) !== 'admin') {
      throw new DirectoryError('Only the owner can post payments and price credits.', 403)
    }
    return settlements.save(data.data, staffActor(request))
  })
}

export function registerMaterialBook(app: FastifyInstance, store: Book) {
  const { materialCatalog, materialBills, materialTrace, materialBook } = store
  if (store.materialIssues) registerIssues(app, store.materialIssues)
  if (store.materialSettlements) registerSettlements(app, store.materialSettlements)
  if (materialBook) app.get('/api/materials/book', () => materialBook())
  if (materialCatalog) registerCatalog(app, materialCatalog)
  if (materialBills) {
    app.get('/api/materials/bills', () => materialBills.read())
    app.put('/api/materials/bills', { bodyLimit: 64 * 1024 }, async request => {
      const data = billInputSchema.safeParse(request.body)
      if (!data.success) throw new MaterialError('Check the bill, amounts, dates and material lines.', 400)
      return materialBills.receive(data.data, staffActor(request))
    })
  }
  if (materialTrace) app.get('/api/materials/trace', async request => {
    const input = z.strictObject({ code: z.string().trim().min(1).max(32) }).safeParse(request.query)
    if (!input.success) throw new MaterialError('Select a material by code.', 400)
    return materialTrace.read(input.data.code)
  })
}
