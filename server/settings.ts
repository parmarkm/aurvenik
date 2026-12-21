import type { Services } from './ports'
import type { FastifyInstance } from 'fastify'
import { defaultSettings, probeSchema, settingsSchema, type ModelConfig, type Section } from '../shared/settings'
import { checkConnection, checkModel } from './assistant/access'
import type { Credentials } from './assistant/credentials'
import { aiInput, prepareAI, readAI } from './ai-settings'
import { staffRole } from './staffIdentity'
import { hasStaffPermission } from '../shared/staff'
import { knownLogos } from './logos'

type Storage = Services['settings']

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
  section: Exclude<Section, 'ai'>, body: unknown, storage: Storage, logos?: Services['logos'],
) {
  const input = settingsSchema.shape[section].safeParse(body)
  if (!input.success) return input.error.issues[0].message
  if ('primaryLogo' in input.data && !(await knownLogos(input.data, logos))) {
    return 'A selected logo is missing. Upload it again before saving.'
  }
  await storage.write(section, input.data)
}

function registerReads(app: FastifyInstance, current: ReturnType<typeof settingsReader>) {
  app.get('/api/settings', current)
  app.get('/api/counter/preferences', async request => {
    const { general, receipt, branding, ai } = await current()
    const available = { enabled: ai.enabled }
    if (!hasStaffPermission(staffRole(request), 'production')) {
      return {
        general: { defaultService: general.defaultService },
        branding: { primaryLogo: branding.primaryLogo }, ai: available,
      }
    }
    // Purchase documents use the same printable identity as receipts.
    const printable = receipt.showContact ? general : { ...general, address: '', phone: '' }
    return { general: printable, branding, receipt, ai: available }
  })
}

export function registerSettings(
  app: FastifyInstance, storage: Storage, keys: Credentials, config?: ModelConfig, logos?: Services['logos'],
) {
  const current = settingsReader(storage, config)
  registerReads(app, current)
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
