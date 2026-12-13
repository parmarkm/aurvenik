import { z } from 'zod'
import { defaultModel, isLocalEndpoint, isLocalModel, type ModelConfig } from '../../shared/settings'
import { discoverApi } from './discovery'
import { ApiFailure, requestJson } from './transport'

const message = z.object({ content: z.string().trim().min(1) })
const chat = z.object({ choices: z.array(z.object({ message })).min(1) })
const native = z.object({ done: z.literal(true), message })

type Message = { role: string; content: string }

export type Target = ModelConfig | { baseUrl: string }

async function checkRoute(config: Target, key?: string): Promise<ModelConfig> {
  if (!isLocalEndpoint(config.baseUrl) || ('model' in config && !isLocalModel(config.model))) {
    throw new ApiFailure('invalid', 'Check the address and model in AI settings.')
  }
  // Existing direct connections have an operator-set model and no stored catalog.
  if ('model' in config && !config.catalog) return config
  const list = await discoverApi(config.baseUrl, key)
  const model = defaultModel(list)
  if (!model) throw new ApiFailure('invalid', 'The API has no default model. Check its configuration.')
  if ('model' in config && (list.catalog !== config.catalog || model !== config.model)) {
    throw new ApiFailure('invalid', 'The default model or API route changed. Check the connection in AI settings.')
  }
  return { baseUrl: config.baseUrl, model, catalog: list.catalog }
}

export async function complete(
  target: Target, messages: Message[], format: unknown, key?: string,
) {
  const config = await checkRoute(target, key)
  const useTags = !config.catalog || config.catalog === 'tags'
  const url = new URL(useTags ? '/api/chat' : '/v1/chat/completions', config.baseUrl)
  const options = useTags
    ? { options: { temperature: 0 }, format }
    : { temperature: 0, response_format: { type: 'json_object' } }
  const body = JSON.stringify({ model: config.model, messages, stream: false, ...options })
  const data = await requestJson(url, key, body)
  const result = (useTags ? native : chat).safeParse(data)
  if (!result.success) throw new ApiFailure('invalid', 'Invalid API response.')
  const content = 'message' in result.data ? result.data.message.content : result.data.choices[0].message.content
  if (key?.trim() && content.includes(key.trim())) throw new ApiFailure('invalid', 'Invalid API response.')
  return content
}
