import { labelRequestSchema } from '../shared/batchLabel'
import { staffActor } from './staff'
import { productionScheduleSchema } from '../shared/productionSchedule'
import type { FastifyInstance } from 'fastify'
import { BatchError, batchInputSchema, batchOutputSchema, outletReceiptSchema, type BatchInput } from '../shared/batches'
import type { ModelConfig } from '../shared/settings'
import { batchQuantityIssue } from '../shared/recipeYield'
import { proposeBatch } from './assistant/batch'
import type { openStore } from './store'

type Storage = Pick<Awaited<ReturnType<typeof openStore>>, 'recipes' | 'menu' | 'batches'>

export function registerBatches(app: FastifyInstance, batches: Storage['batches']) {
  app.get('/api/batches', async () => batches.read())
  registerProduction(app, batches)
  app.put<{ Params: { number: string } }>('/api/batches/:number/label', async request => {
    const number = Number(request.params.number)
    const input = labelRequestSchema.safeParse(request.body)
    if (!/^\d+$/.test(request.params.number) || number < 1 || number > 2147483647 || !input.success) {
      throw new BatchError('Check the batch number and label request.', 400)
    }
    const plan = await batches.label(number, input.data, staffActor(request))
    return plan.labelJob
  })
  registerMovement(app, 'receipts', batches.receive)
  registerMovement(app, 'dispatches', batches.dispatch)
  app.put('/api/batches', async request => {
    const input = batchInputSchema.safeParse(request.body)
    if (!input.success) throw new BatchError('Check the product, packet count and dates.', 400)
    return batches.save(input.data)
  })
}

function registerProduction(app: FastifyInstance, batches: Storage['batches']) {
  app.put<{ Params: { number: string } }>('/api/batches/:number/output', async request => {
    const number = Number(request.params.number)
    const output = batchOutputSchema.safeParse(request.body)
    if (!/^\d+$/.test(request.params.number) || number < 1 || number > 2147483647 || !output.success) {
      throw new BatchError('Check the batch number, actual output, expiry and shortage reason.', 400)
    }
    return batches.complete(number, output.data, staffActor(request))
  })
  app.put<{ Params: { number: string } }>('/api/batches/:number/production', async request => {
    const number = Number(request.params.number)
    const input = productionScheduleSchema.safeParse(request.body)
    if (!/^\d+$/.test(request.params.number) || number < 1 || number > 2147483647 || !input.success) {
      throw new BatchError('Check the batch number, ready time, start quantity and shortage reason.', 400)
    }
    return batches.schedule(number, input.data, staffActor(request))
  })
}

function registerMovement(app: FastifyInstance, segment: string, save: Storage['batches']['receive']) {
  app.put<{ Params: { number: string } }>('/api/batches/:number/' + segment, async request => {
    const number = Number(request.params.number)
    const receipt = outletReceiptSchema.safeParse(request.body)
    if (!/^\d+$/.test(request.params.number) || number < 1 || number > 2147483647 || !receipt.success) {
      throw new BatchError('Check the batch number, dispatch, quantity and piece numbers.', 400)
    }
    return save(number, receipt.data, staffActor(request))
  })
}

async function planningContext(store: Storage) {
  const today = store.batches.day()
  const menu = await store.menu.read()
  const recipes = await store.recipes.list()
  return { today, menu, recipes }
}

export async function batchProposal(
  store: Storage, prompt: string, config: ModelConfig, key?: string,
): Promise<Omit<BatchInput, 'operationId'>> {
  const { today, menu, recipes } = await planningContext(store)
  const proposal = await proposeBatch(prompt, menu, config, key)
  const product = menu.products.find(item => item.id === proposal.productId)
  if (product?.stockMode && product.stockMode !== 'batch') throw new BatchError('Choose a bakery batch item.', 400)
  const target = (recipe: { productId: string }) => recipe.productId === proposal.productId
  const recipe = recipes.find(target)
  if (!recipe) throw new BatchError('Save a recipe for this item before planning a batch.', 400)
  const issue = batchQuantityIssue(proposal.quantity, recipe.yieldUnits)
  if (issue) throw new BatchError(issue, 400)
  const current = await planningContext(store)
  if (current.today !== today || current.menu.revision !== menu.revision ||
    current.recipes.find(target)?.revision !== recipe.revision) {
    throw new BatchError('The date, menu or recipe changed. Refresh batches and review again.', 409)
  }
  return { ...proposal, manufactured: today, menuRevision: menu.revision, recipeRevision: recipe.revision }
}
