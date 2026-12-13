import { z } from 'zod'
import { isLocalEndpoint, isLocalModel, type ModelConfig } from '../../shared/settings'

const response = z.object({
  done: z.literal(true),
  message: z.object({ content: z.string() }),
})
const tags = z.object({
  models: z.array(z.object({
    name: z.string(),
    model: z.string().optional(),
    remote_model: z.string().nullish(),
    remote_host: z.string().nullish(),
  })),
})

function endpoint(baseUrl: string, path: '/api/chat' | '/api/tags'): URL {
  if (!isLocalEndpoint(baseUrl)) {
    throw Object.assign(new Error('Enter a local Ollama address.'), { statusCode: 400 })
  }
  return new URL(path, baseUrl)
}

function localNames(payload: unknown): string[] {
  const names = new Set<string>()
  for (const entry of tags.parse(payload).models) {
    if (entry.remote_model || entry.remote_host) continue
    if (entry.model && !isLocalModel(entry.model)) continue
    if (isLocalModel(entry.name)) names.add(entry.name)
  }
  return [...names]
}

function unavailable() {
  return Object.assign(new Error('The local assistant is unavailable.'), { statusCode: 503 })
}

export async function listLocalModels(baseUrl: string): Promise<string[]> {
  const url = endpoint(baseUrl, '/api/tags')
  try {
    const result = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5_000) })
    if (!result.ok) throw new Error('Model list request failed')
    return localNames(await result.json())
  } catch {
    throw unavailable()
  }
}

type Message = { role: string; content: string }

export async function ollamaCompletion(
  config: ModelConfig, messages: Message[], format: unknown,
): Promise<string> {
  if (!isLocalModel(config.model)) throw unavailable()
  const result = await fetch(endpoint(config.baseUrl, '/api/chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: config.model, messages, format,
      stream: false, options: { temperature: 0 },
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  })
  if (!result.ok) throw unavailable()
  const { message } = response.parse(await result.json())
  return message.content
}
