import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { defaultSettings, endpointSchema, settingsSchema, type Settings } from '../shared/settings'
import { listLocalModels } from './assistant'
import type { openStore } from './store'

type Storage = Awaited<ReturnType<typeof openStore>>['settings']
type Ollama = Pick<Settings['ai'], 'baseUrl' | 'model'>
const testServer = z.strictObject({ baseUrl: endpointSchema })

// Existing installations can still use environment defaults until their first AI save.
function initialAI(config?: Ollama): Settings['ai'] {
  const parsed = settingsSchema.shape.ai.safeParse({ ...config, enabled: true })
  return parsed.success ? parsed.data : defaultSettings.ai
}

export function registerSettings(app: FastifyInstance, storage: Storage, config?: Ollama) {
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
  app.post('/api/settings/ai/test', async (request, reply) => {
    const input = testServer.safeParse(request.body)
    if (!input.success) return reply.code(400).send({ message: 'Enter a local Ollama address.' })
    return { models: await listLocalModels(input.data.baseUrl) }
  })
  return async () => (await current()).ai
}
