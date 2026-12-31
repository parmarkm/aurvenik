import { billingPrompt } from '../shared/billingPrompt'
import { requiredGrant, pickupPrompt } from '../shared/preorders/requests'
import { identity } from './staffIdentity'
import type { Services } from './ports'
import { evaluationId } from '../shared/evaluations'
import { evaluate } from './assistant/evaluation'
import { requestScope } from './staffScope'
import { staffActor, staffRole } from './staff'
import { supplyPrompt } from '../shared/supplyPrompt'
import { checkedAnswer, checkRoute, salesReader } from './assistant/promptAccess'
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

type Operations = Pick<Services, 'menu' | 'today' | 'recipes' | 'batches' | 'supply' | 'preorderSettings'>
type Connection = ReturnType<typeof registerSettings>
type Handler<T> = (input: T, config: ModelConfig, key: string | undefined, request: FastifyRequest) => Promise<unknown>

const question = z.strictObject({ prompt: z.string().trim().min(1).max(500) })
const revision = menuEditSchema.shape.revision
const orderRequest = question.extend({ basket: basketSchema, revision: revision.default(0) })
const menuRequest = question.extend({ revision })

async function permittedSite(request: FastifyRequest, text: string, supply: Services['supply']) {
  const role = staffRole(request)
  if (role === 'admin') return true
  const site = supplyPrompt(text)?.site
  if (!site) return true
  const book = await supply?.read({ username: staffActor(request), role })
  return book?.sites.some(row => row.code === site)
}

function assistant(app: FastifyInstance, currentAI: Connection, keys: Credentials, { supply, preorderSettings }: Operations) {
  return function register<T>(path: string, schema: z.ZodType<T>, handle: Handler<T>) {
    app.post('/api/assistant' + path, async (request, reply) => {
      const input = schema.safeParse(request.body)
      if (!input.success) return reply.code(400).send({ message: 'Check the request and try again.' })
      const text = (input.data as {prompt?: string}).prompt
      const required = !path && text && requiredGrant(text)
      if (required && text) {
        const grant = await preorderSettings?.access(identity(request))
        if (grant?.actions.some(key => required.includes(key))) return { task: 'sales' }
        if (grant || pickupPrompt(text)) return reply.code(403).send({ message: 'No permission for this pre-order action.' })
      }
      if (!path && text && !required) {
        const action = billingPrompt(text)?.action
        if (action === 'preorder' || action === 'fulfil' || action === 'cancel') {
          const grant = await preorderSettings?.access(identity(request))
          if (grant && !grant.actions.includes(action === 'preorder' ? 'book' : action)) {
            return reply.code(403).send({ message: 'No permission for this pre-order action.' })
          }
        }
      }
      const route = text ? checkRoute(path, text, staffRole(request), requestScope(request) ?? null) : {}
      if (route.invalid) {
        return reply.code(422).send({ message: 'Use a supported prompt or open the workspace. Keep passwords and API keys out of prompts.' })
      }
      if (route.destination === 'inventory' && text && !await permittedSite(request, text, supply)) {
        return reply.code(403).send({ message: 'Choose a receiving site assigned to this account.' })
      }
      if (route.destination) return { task: route.destination }
      const config = await currentAI()
      if (!config.enabled && !route.recipe) throw new ApiFailure('unavailable', 'Enable AI in Settings or continue manually.')
      const key = !route.recipe && config.requiresKey ? await keys.read(config.baseUrl) : undefined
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
  const prompt = assistant(app, currentAI, keys, store)
  prompt('/check', z.strictObject({ id: evaluationId }), ({ id }, config, key) => evaluate(id, config, key))
  prompt('', question, async ({ prompt }, config, key, request) => {
    const role = staffRole(request)
    const today = salesReader(role, () => store.today())
    return checkedAnswer(await askAssistant(prompt, today, config, key), prompt, role)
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
