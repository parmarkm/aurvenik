import type { ApiCheck, ApiProbe, KeyRequest, ModelCheck } from '../../shared/settings'
import type { Credentials } from './credentials'
import { discoverApi } from './discovery'
import { ApiFailure } from './transport'
import { checkSalesIntent } from './index'

function keyChallenge(rejected: boolean): KeyRequest {
  return { state: 'key-required', rejected }
}

// Never retry a rejected user-entered key with another credential.
async function authenticate<T>(input: ApiProbe, keys: Credentials, check: (key?: string) => Promise<T>) {
  try {
    return await check(input.apiKey)
  } catch (error) {
    if (!(error instanceof ApiFailure) || error.kind !== 'auth') throw error
    if (input.apiKey) return keyChallenge(true)
  }
  const saved = await keys.read(input.baseUrl)
  if (!saved) return keyChallenge(false)
  try {
    return await check(saved)
  } catch (error) {
    if (error instanceof ApiFailure && error.kind === 'auth') return keyChallenge(true)
    throw error
  }
}

export function checkConnection(input: ApiProbe, keys: Credentials): Promise<ApiCheck> {
  return authenticate(input, keys, async key => {
    const list = await discoverApi(input.baseUrl, key)
    return { ...list, state: 'ready' as const, requiresKey: !!key }
  })
}

export function checkModel(input: ApiProbe, keys: Credentials): Promise<ModelCheck> {
  return authenticate(input, keys, async key => {
    await checkSalesIntent(input.baseUrl, key)
    return { ok: true as const, requiresKey: !!key }
  })
}
