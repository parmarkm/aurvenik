import { z } from 'zod'
import { isLocalEndpoint, isLocalModel, type Catalog } from '../../shared/settings'
import { ApiFailure, requestJson } from './transport'

const tokenLimit = z.int().positive().optional().catch(undefined)
const details = z.object({ max_input_tokens: tokenLimit, max_tokens: tokenLimit })
const metadata = {
  model: z.string().nullish(),
  remote_model: z.string().nullish(),
  remote_host: z.string().nullish(),
}
const entry = z.object({ name: z.string(), ...metadata })
type Entry = z.infer<typeof entry> & { model_info?: z.infer<typeof details> | null }

const info = z.object({
  data: z.array(z.object({ model_name: z.string(), ...metadata, model_info: details.nullish() })),
}).transform(({ data }) => data.map(({ model_name, ...rest }) => ({ name: model_name, ...rest })))

const models = z.object({
  data: z.array(z.object({ id: z.string(), ...metadata })),
}).transform(({ data }) => data.map(({ id, ...rest }) => ({ name: id, ...rest })))

const tags = z.object({ models: z.array(entry) }).transform(({ models }) => models)
const routes = [
  ['info', '/model/info', info],
  ['models', '/v1/models', models],
  ['tags', '/api/tags', tags],
] as const

function localName(row: Entry, key?: string) {
  if (row.remote_model || row.remote_host) return false
  if (row.model && !isLocalModel(row.model)) return false
  return isLocalModel(row.name) && !(key && row.name.includes(key))
}

function project(catalog: Catalog['catalog'], rows: Entry[], key?: string): Catalog {
  const names = new Set<string>()
  const limits: NonNullable<Catalog['limits']> = []
  for (const row of rows) {
    if (!localName(row, key) || names.has(row.name)) continue
    names.add(row.name)
    const info = row.model_info
    if (!info?.max_input_tokens && !info?.max_tokens) continue
    const limit: (typeof limits)[number] = { name: row.name }
    if (info.max_input_tokens) limit.maxInputTokens = info.max_input_tokens
    if (info.max_tokens) limit.maxTokens = info.max_tokens
    limits.push(limit)
  }
  return { catalog, models: [...names], ...(limits.length ? { limits } : {}) }
}

export async function discoverApi(baseUrl: string, key?: string): Promise<Catalog> {
  if (!isLocalEndpoint(baseUrl)) {
    throw new ApiFailure('invalid', 'Use localhost or a private IP address with no path.')
  }
  let needsKey = false
  for (const [catalog, path, schema] of routes) {
    try {
      const json = await requestJson(new URL(path, baseUrl), key)
      const rows = schema.safeParse(json)
      if (rows.success) return project(catalog, rows.data, key?.trim())
    } catch (error) {
      if (!(error instanceof ApiFailure)) throw new ApiFailure('unavailable', 'Couldn’t reach the AI server.')
      if (error.kind === 'missing' || error.kind === 'invalid') continue
      if (error.kind !== 'auth' || key) throw error
      needsKey = true
    }
  }
  if (needsKey) throw new ApiFailure('auth', 'An API key is required to list models on this server.')
  throw new ApiFailure('invalid', 'No supported model list was found. Check the server address and port.')
}
