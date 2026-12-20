import { createHash } from 'node:crypto'
import type { ZodType } from 'zod'

export function digest(data: Uint8Array | string) {
  return createHash('sha256').update(data).digest('hex')
}

export function check(valid: unknown, path: string, fix: string): asserts valid {
  if (!valid) throw Object.assign(new Error(`${path} — ${fix}`), { statusCode: 400 })
}

function at(value: unknown, key: PropertyKey): unknown {
  if (!value || typeof value !== 'object') return
  return (value as Record<PropertyKey, unknown>)[key]
}

function describe(value: unknown, keys: PropertyKey[]) {
  let path = '$'
  for (const key of keys) {
    value = at(value, key)
    const id = at(value, 'sourceProductId') ?? at(value, 'sourceSku')
    if (typeof key === 'number') path += `[${key}]`
    else path += /^[\w-]{1,64}$/.test(String(key)) ? '.' + String(key) : '[entry]'
    if (typeof id === 'string' && /^[\w-]{1,64}$/.test(id)) path += ` (${id})`
  }
  return path
}

export function validate<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (result.success) return result.data
  const path = describe(value, result.error.issues[0].path)
  const tip = path.includes('_mg') ? 'Supply a positive whole number of milligrams.'
    : 'Check this value against the reference-only schema and export the file again.'
  check(false, path, tip)
}
