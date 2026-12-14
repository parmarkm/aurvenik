import { evaluationId } from '../shared/evaluations'
import { evaluate } from './assistant/evaluation'
import { staffRole } from './staff'
import { allowsTask } from '../shared/tasks'
import { privatePrompt, staffPrompt } from '../shared/staffPrompt'
import { DirectoryError } from '../shared/directory'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { basketSchema } from '../shared/basket'
import { MenuError, menuEditSchema } from '../shared/products'
import type { ModelConfig } from '../shared/settings'
import { askAssistant } from './assistant'
import { batchProposal } from './batches'
import { recipeProposal } from './recipes'
import { proposeHold } from './assistant/hold'
import { proposeOrder } from './assistant/order'
import { proposeProduct } from './assistant/product'
import type { Credentials } from './assistant/credentials'
import { ApiFailure } from './assistant/transport'
import type { registerSettings } from './settings'
import type { openStore } from './store'

type Operations = Pick<Awaited<ReturnType<typeof openStore>>, 'menu' | 'today' | 'recipes' | 'batches'>
type Connection = ReturnType<typeof registerSettings>
type Handler<T> = (input: T, config: ModelConfig, key: string | undefined, request: FastifyRequest) => Promise<unknown>

const question = z.strictObject({ prompt: z.string().trim().min(1).max(500) })
const revision = menuEditSchema.shape.revision
const orderRequest = question.extend({ basket: basketSchema, revision: revision.default(0) })
const menuRequest = question.extend({ revision })

function assistant(app: FastifyInstance, currentAI: Connection, keys: Credentials) {
  return function register<T>(path: string, schema: z.ZodType<T>, handle: Handler<T>) {
    app.post('/api/assistant' + path, async (request, reply) => {
      const input = schema.safeParse(request.body)
      if (!input.success) return reply.code(400).send({ message: 'Check the request and try again.' })
      const text = (input.data as {prompt?: string}).prompt
      if (text && privatePrompt(text) && (path || !staffPrompt(text))) {
        return reply.code(422).send({ message: 'Use Staff or Settings for credentials. Never include passwords or API keys in prompts.' })
      }
      const config = await currentAI()
      if (!config.enabled) throw new ApiFailure('unavailable', 'Enable AI in Settings or continue manually.')
      const key = config.requiresKey ? await keys.read(config.baseUrl) : undefined
      return handle(input.data, config, key, request)
    })
  }
}

async function items(menu: Operations['menu'], revision: number) {
  const data = await menu.read()
  if (revision !== data.revision) {
    throw new MenuError('The menu changed. Refresh it under Menu items and review your request again.', 409)
  }
  return data.products
}

export function registerPrompts(app: FastifyInstance, store: Operations, currentAI: Connection, keys: Credentials) {
  const prompt = assistant(app, currentAI, keys)
  prompt('/check', z.strictObject({ id: evaluationId }), ({ id }, config, key) => evaluate(id, config, key))
  prompt('', question, async ({ prompt }, config, key, request) => {
    const role = staffRole(request)
    const today = () => {
      if (!allowsTask(role, 'order')) throw new DirectoryError('Only counter staff can read sales.', 403)
      return store.today()
    }
    const answer = await askAssistant(prompt, today, config, key)
    if ('task' in answer && !allowsTask(role, answer.task)) {
      throw new DirectoryError('Your account does not have access to this workspace.', 403)
    }
    return answer
  })
  prompt('/batch', question, ({ prompt }, config, key) => batchProposal(store, prompt, config, key))
  prompt('/recipe', question, ({ prompt }, config, key) => recipeProposal(store, prompt, config, key))
  prompt('/hold', question, ({ prompt }, config, key) => proposeHold(prompt, config, key))
  prompt('/order', orderRequest, async ({ prompt, basket, revision }, config, key) => {
    const products = await items(store.menu, revision)
    const target = await proposeOrder(prompt, basket, products.filter(p => p.active), config, key)
    await items(store.menu, revision)
    return target
  })
  prompt('/menu', menuRequest, async ({ prompt, revision }, config, key) => {
    const products = await items(store.menu, revision)
    const target = await proposeProduct(prompt, products, config, key)
    await items(store.menu, revision)
    return target
  })
}
