import type { FastifyInstance } from 'fastify'
import { connectionSchema, defaultSettings, gatewayTestSchema, settingsSchema, type Settings } from '../shared/settings'
import { checkSalesIntent, listLocalModels } from './assistant'
import { listGatewayModels } from './assistant/litellm'
import type { openStore } from './store'

type Storage = Awaited<ReturnType<typeof openStore>>['settings']
type InitialModel = Omit<Settings['ai'], 'enabled'>

// Existing installations can still use environment defaults until their first AI save.
function initialAI(config?: InitialModel): Settings['ai'] {
  const parsed = settingsSchema.shape.ai.safeParse({ ...config, enabled: true })
  return parsed.success ? parsed.data : defaultSettings.ai
}

function registerChecks(app: FastifyInstance) {
  app.post('/api/settings/ai/test', async (request, reply) => {
    const input = connectionSchema.safeParse(request.body)
    if (!input.success) return reply.code(400).send({ message: 'Check the provider and its local address.' })
    if (input.data.provider === 'litellm') return listGatewayModels()
    return { models: await listLocalModels(input.data.baseUrl) }
  })
  app.post('/api/settings/ai/test-model', async (request, reply) => {
    const input = gatewayTestSchema.safeParse(request.body)
    if (!input.success) return reply.code(400).send({ message: 'Test the default route on the local LiteLLM gateway.' })
    if (!await checkSalesIntent(input.data)) {
      return reply.code(422).send({ message: 'The default route did not recognize the sample sales question.' })
    }
    return { ok: true }
  })
}

export function registerSettings(app: FastifyInstance, storage: Storage, config?: InitialModel) {
  const fallback = initialAI(config)
  const current = async () => ({ ...defaultSettings, ai: fallback, ...await storage.read() })

  app.get('/api/settings', current)
  app.put<{ Params: { section: string } }>('/api/settings/:section', async (request, reply) => {
    const section = settingsSchema.keyof().safeParse(request.params.section)
    if (!section.success) return reply.code(404).send({ message: 'Unknown settings section.' })
    const input = settingsSchema.shape[section.data].safeParse(request.body)
    if (!input.success) return reply.code(400).send({ message: input.error.issues[0].message })
    await storage.write(section.data, input.data)
    return current()
  })
  registerChecks(app)
  return async () => (await current()).ai
}
