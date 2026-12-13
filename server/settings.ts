import type { FastifyInstance } from 'fastify'
import { defaultSettings, probeSchema, settingsSchema, type ModelConfig, type Section } from '../shared/settings'
import { checkConnection, checkModel } from './assistant/access'
import type { Credentials } from './assistant/credentials'
import { aiInput, prepareAI, readAI } from './ai-settings'
import { knownLogos } from './logos'
import type { LogoStore } from './store/logos'
import type { openStore } from './store'

type Storage = Awaited<ReturnType<typeof openStore>>['settings']

function registerChecks(app: FastifyInstance, keys: Credentials) {
  const checks = { test: checkConnection, 'test-model': checkModel }
  for (const [name, check] of Object.entries(checks)) {
    app.post('/api/settings/ai/' + name, async (request, reply) => {
      const input = probeSchema.safeParse(request.body)
      if (!input.success) return reply.code(400).send({ message: 'Check the API address and credentials.' })
      return check(input.data, keys)
    })
  }
}

function settingsReader(storage: Storage, config?: ModelConfig) {
  const initial = config ? readAI({ ...config, enabled: true }) : defaultSettings.ai
  return async () => {
    const saved = await storage.read()
    return { ...defaultSettings, ...saved, ai: saved.ai ? readAI(saved.ai) : initial }
  }
}

async function savePreference(
  section: Exclude<Section, 'ai'>, body: unknown, storage: Storage, logos?: LogoStore,
) {
  const input = settingsSchema.shape[section].safeParse(body)
  if (!input.success) return input.error.issues[0].message
  if ('primaryLogo' in input.data && !(await knownLogos(input.data, logos))) {
    return 'A selected logo is missing. Upload it again before saving.'
  }
  await storage.write(section, input.data)
}

export function registerSettings(
  app: FastifyInstance, storage: Storage, keys: Credentials, config?: ModelConfig, logos?: LogoStore,
) {
  const current = settingsReader(storage, config)
  app.get('/api/settings', current)
  app.put<{ Params: { section: string } }>('/api/settings/:section', async (request, reply) => {
    const section = settingsSchema.keyof().safeParse(request.params.section)
    if (!section.success) return reply.code(404).send({ message: 'Unknown settings section.' })
    if (section.data === 'ai') {
      const input = aiInput.safeParse(request.body)
      if (!input.success) return reply.code(400).send({ message: 'Check the API settings and default model.' })
      const next = await prepareAI(input.data, (await current()).ai, keys)
      await storage.write('ai', next)
    } else {
      const message = await savePreference(section.data, request.body, storage, logos)
      if (message) return reply.code(400).send({ message })
    }
    return current()
  })
  registerChecks(app, keys)
  return async () => (await current()).ai
}
