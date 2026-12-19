import { useEffect, useRef, useState } from 'react'
import { apiKeySchema, defaultModel, type ApiCheck, type ApiProbe, type Settings } from '../../shared/settings'
import { ApiError, checkApi, testModel } from '../api'
import { serverAddress, splitAddress, type Address } from './address'

type AI = Settings['ai']
export type Props = { value: AI; change: (value: AI, key: string) => void }
type State = {
  busy?: 'connection' | 'model'
  error?: string
  needsKey?: boolean
  connected?: boolean
  passed?: boolean
  limit?: number
}

function interpret(data: ApiCheck): State {
  if (data.state === 'key-required') {
    return { needsKey: true, error: data.rejected ? 'The API rejected the key. Check it and try again.' : undefined }
  }
  const model = defaultModel(data)
  if (!model) return { error: 'The API responded but has no default model. Configure default on the server and retry.' }
  return { connected: true, limit: data.limits?.find(item => item.name === model)?.maxInputTokens }
}

function useChecks() {
  const [state, report] = useState<State>({})
  const sequence = useRef(0)
  useEffect(() => () => { sequence.current++ }, [])
  function reset(next: State = {}) {
    sequence.current++
    report(next)
  }
  async function run(busy: State['busy'], operation: () => Promise<() => void>) {
    const id = ++sequence.current
    report({ ...state, error: undefined, passed: false, busy })
    try {
      const apply = await operation()
      if (id === sequence.current) apply()
    } catch (failure) {
      const error = failure instanceof ApiError ? failure.message : 'Couldn’t reach the counter. Try again.'
      if (id === sequence.current) {
        const previous = busy === 'model' ? { connected: state.connected, limit: state.limit } : {}
        report({ ...previous, error, needsKey: state.needsKey })
      }
    }
  }
  return { state, report, reset, run }
}

// An open catalogue can front a protected chat endpoint. A model test determines
// whether the existing chat credential is still needed for this exact route.
export function discoveredModel(value: AI, baseUrl: string, data: ApiCheck): AI {
  const model = data.state === 'ready' && defaultModel(data)
  const draft = { enabled: value.enabled, baseUrl }
  if (!model || data.state !== 'ready') return { ...draft, model: '' }
  const same = value.baseUrl === baseUrl && value.catalog === data.catalog && value.model === model
  const requiresKey = data.requiresKey || (same && !!value.requiresKey)
  return { ...draft, model, catalog: data.catalog, requiresKey }
}

function useProbe({ value, change }: Props, key: string, checks: ReturnType<typeof useChecks>) {
  return async (input: ApiProbe) => {
    const data = await checkApi(input)
    return () => {
      checks.report(interpret(data))
      change(discoveredModel(value, input.baseUrl, data), key)
    }
  }
}

function connectionInput(fields: Address, key: string, needsKey?: boolean) {
  const address = serverAddress(fields)
  if (!address.baseUrl) return { error: address.error }
  const apiKey = apiKeySchema.safeParse(key).data
  if (needsKey && !apiKey) return { error: 'Enter your API key to continue.' }
  return { input: { baseUrl: address.baseUrl, apiKey } }
}

export function useApiSetup(props: Props) {
  const { value, change } = props
  const [fields, setFields] = useState(() => splitAddress(value.baseUrl))
  const [key, setKey] = useState('')
  const checks = useChecks()
  const { state, report, run } = checks
  const probe = useProbe(props, key, checks)
  function edit(next: Address, newKey?: string) {
    setFields(next)
    setKey(newKey ?? '')
    checks.reset({ needsKey: newKey !== undefined })
    change({ enabled: value.enabled, baseUrl: serverAddress(next).baseUrl ?? '', model: '' }, newKey ?? '')
  }
  function connect() {
    const { input, error } = connectionInput(fields, key, state.needsKey)
    if (!input) return report({ error, needsKey: state.needsKey })
    void run('connection', () => probe(input))
  }
  const test = () => run('model', () => verify(props, key, checks))
  const toggle = () => change({ ...value, enabled: !value.enabled }, key)
  return { fields, key, state, edit, connect, test, toggle }
}

async function verify({ value, change }: Props, key: string, checks: ReturnType<typeof useChecks>) {
  const data = await testModel({ baseUrl: value.baseUrl, apiKey: key || undefined })
  return () => {
    if ('state' in data) {
      checks.report(interpret(data))
      change({ ...value, model: '' }, key)
    } else {
      checks.report({ connected: true, passed: true, limit: checks.state.limit })
      change({ ...value, requiresKey: data.requiresKey }, key)
    }
  }
}

export type Setup = ReturnType<typeof useApiSetup>
