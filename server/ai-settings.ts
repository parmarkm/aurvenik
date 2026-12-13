import { z } from 'zod'
import { apiKeySchema, defaultModel, defaultSettings, settingsSchema, type Settings } from '../shared/settings'
import type { Credentials } from './assistant/credentials'
import { checkSalesIntent } from './assistant'
import { discoverApi } from './assistant/discovery'
import { ApiFailure } from './assistant/transport'

type AI = Settings['ai']
const aiSchema = settingsSchema.shape.ai
export const aiInput = aiSchema.safeExtend({ apiKey: apiKeySchema.optional() })
  .refine(input => !input.apiKey || (input.catalog && input.requiresKey), 'Check the key requirement.')
type Input = z.infer<typeof aiInput>

// Translate pre-discovery rows on read. Never expose the old provider field or secrets in settings.
export function readAI(value: unknown): AI {
  const saved = z.object({ provider: z.enum(['ollama', 'litellm']).optional() }).passthrough().safeParse(value)
  if (!saved.success) return defaultSettings.ai
  const { provider, ...config } = saved.data
  if (provider === 'litellm') {
    if (config.baseUrl !== 'http://127.0.0.1:4000') return defaultSettings.ai
    Object.assign(config, { catalog: 'info', requiresKey: true })
  }
  return aiSchema.safeParse(config).data ?? defaultSettings.ai
}

function unchanged(next: AI, current: AI) {
  return next.baseUrl === current.baseUrl && next.catalog === current.catalog
    && next.model === current.model && next.requiresKey === current.requiresKey
}

// Validate the selected route again before committing a new address or credential.
export async function prepareAI(input: Input, current: AI, keys: Credentials): Promise<AI> {
  const { apiKey, ...next } = input
  if (!apiKey && unchanged(next, current)) return next
  if (!next.enabled && !next.model && !next.requiresKey && !next.catalog) return next
  if (!next.catalog) {
    throw new ApiFailure('invalid', 'Test the connection before saving these API settings.')
  }
  const key = next.requiresKey ? apiKey ?? await keys.read(next.baseUrl) : undefined
  if (next.requiresKey && !key) throw new ApiFailure('auth', 'Enter the API key and test the connection.')
  const list = await discoverApi(next.baseUrl, key)
  if (list.catalog !== next.catalog || defaultModel(list) !== next.model) {
    throw new ApiFailure('invalid', 'The default model or API route changed. Check the connection again.')
  }
  if (apiKey) {
    // A public catalog can succeed even when the chat endpoint would reject the key.
    await checkSalesIntent(next.baseUrl, apiKey)
    await keys.save(next.baseUrl, apiKey)
  }
  return next
}
