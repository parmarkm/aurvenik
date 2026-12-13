import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { gatewayAlias, isLocalModel, liteLLMOrigin } from '../../shared/settings'

export class GatewayError extends Error {
  readonly statusCode = 503
}

const tokenLimit = z.int().positive().optional().catch(undefined)
const catalog = z.object({
  data: z.array(z.object({
    model_name: z.string(),
    model_info: z.object({ max_input_tokens: tokenLimit, max_tokens: tokenLimit }).nullish(),
  })),
})
const completion = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().trim().min(1) }) })).min(1),
})

async function gatewayKey() {
  const path = join(homedir(), '.config', 'ai-stack', 'lan-litellm-key')
  const key = await readFile(path, 'utf8').then(text => text.trim()).catch(() => '')
  if (!/^[!-~]{1,8192}$/.test(key)) {
    throw new GatewayError('Check the LiteLLM key file at ~/.config/ai-stack/lan-litellm-key on the counter.')
  }
  return key
}

type Path = '/model/info' | '/v1/chat/completions'

async function gatewayRequest(path: Path, key: string, body?: string) {
  // Neither the destination nor the key path can be supplied by a browser.
  const headers = { Authorization: 'Bearer ' + key }
  const options = body
    ? { method: 'POST', body, headers: { ...headers, 'Content-Type': 'application/json' } }
    : { method: 'GET', headers }
  const result = await fetch(new URL(path, liteLLMOrigin), {
    ...options,
    redirect: 'error',
    signal: AbortSignal.timeout(body ? 45_000 : 5_000),
  })
  if (result.ok) return result.json()
  await result.body?.cancel()
  if (result.status === 401 || result.status === 403) {
    throw new GatewayError('LiteLLM denied access. Check the key and its model permissions.')
  }
  throw new GatewayError('LiteLLM could not complete the request. Check the gateway and model.')
}

async function gatewayResponse<T>(path: Path, schema: z.ZodType<T>, body?: string) {
  const key = await gatewayKey()
  try {
    const data = schema.parse(await gatewayRequest(path, key, body))
    if (JSON.stringify(data).includes(key)) throw new GatewayError('LiteLLM returned an unsafe response.')
    return data
  } catch (error) {
    if (error instanceof GatewayError) throw error
    if (error instanceof SyntaxError || error instanceof z.ZodError) {
      throw new GatewayError('LiteLLM returned an invalid response.')
    }
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new GatewayError('LiteLLM timed out. Check that the gateway and model are ready.')
    }
    throw new GatewayError('Couldn’t reach LiteLLM. Check that it is running on port 4000.')
  }
}

type Limit = { name: string; maxInputTokens?: number; maxTokens?: number }

export async function listGatewayModels() {
  const { data } = await gatewayResponse('/model/info', catalog)
  const models = new Set<string>()
  const limits: Limit[] = []
  for (const { model_name: name, model_info: info } of data) {
    if (!isLocalModel(name) || models.has(name)) continue
    models.add(name)
    const limit: Limit = { name }
    if (info?.max_input_tokens) limit.maxInputTokens = info.max_input_tokens
    if (info?.max_tokens) limit.maxTokens = info.max_tokens
    if (limit.maxInputTokens || limit.maxTokens) limits.push(limit)
  }
  return { models: [...models], limits }
}

type Message = { role: string; content: string }

export async function gatewayCompletion(messages: Message[]): Promise<string> {
  const body = JSON.stringify({
    model: gatewayAlias,
    messages,
    response_format: { type: 'json_object' },
    stream: false,
    temperature: 0,
  })
  const { choices } = await gatewayResponse('/v1/chat/completions', completion, body)
  return choices[0].message.content
}
