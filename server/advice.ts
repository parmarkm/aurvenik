import { createHash } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { productionForecast } from '../shared/advice/forecast'
import type { AdviceBook, AdviceInputs, Scenario } from '../shared/advice/types'
import { BatchError, batchInputSchema } from '../shared/batches'
import { rankAdvice } from './assistant/advice'
import type { Credentials } from './assistant/credentials'
import { ApiFailure } from './assistant/transport'
import type { registerSettings } from './settings'

type Source = () => Promise<AdviceInputs>
type Connection = ReturnType<typeof registerSettings>

const productId = batchInputSchema.shape.productId
const options = z.strictObject({
  scenario: z.strictObject({ productId, target: z.int().min(0).max(9999) }).optional(),
})
const review = options.extend({ productId, revision: z.string().regex(/^[0-9a-f]{64}$/) })
type Review = z.infer<typeof review>

async function snapshot(read: Source, scenario?: Scenario): Promise<AdviceBook> {
  const input = await read()
  const { today, menuRevision, asOf } = input
  const rows = productionForecast(input, scenario)
  if (scenario && !rows.some(row => row.productId === scenario.productId)) {
    throw new BatchError('Choose a current bakery or made-to-order product.', 400)
  }
  // A clock tick alone cannot invalidate a review. Include all shared-material projections.
  const basis = { today, menuRevision, rows, scenario }
  const revision = createHash('sha256').update(JSON.stringify(basis)).digest('hex')
  return { ...basis, revision, asOf }
}

async function currentRow(read: Source, input: Review) {
  const book = await snapshot(read, input.scenario)
  const item = book.rows.find(row => row.productId === input.productId)
  if (!item || book.revision !== input.revision) {
    throw new BatchError('Sales, plans or stock changed. Refresh advice and review the latest figures.', 409)
  }
  return item
}

export function registerAdvice(app: FastifyInstance, read: Source, currentAI: Connection, keys: Credentials) {
  app.post('/api/production-advice', async request => {
    const input = options.safeParse(request.body)
    if (!input.success) throw new BatchError('Check the product and enter a whole target from 0 to 9999.', 400)
    return snapshot(read, input.data.scenario)
  })
  app.post('/api/production-advice/review', async request => {
    const input = review.safeParse(request.body)
    if (!input.success) throw new BatchError('Refresh production advice and choose a product.', 400)
    const config = await currentAI()
    if (!config.enabled) throw new ApiFailure('unavailable', 'Enable AI in Settings or use the local forecast.')
    const row = await currentRow(read, input.data)
    const key = config.requiresKey ? await keys.read(config.baseUrl) : undefined
    const result = await rankAdvice(row, config, key)
    await currentRow(read, input.data)
    return result
  })
}
