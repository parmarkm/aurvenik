import { useState } from 'react'
import { CheckCircle2, LoaderCircle } from 'lucide-react'
import { gatewayAlias, liteLLMOrigin, type ModelList } from '../../shared/settings'
import { ApiError, discoverModels, testModel } from '../api'

const gateway = { provider: 'litellm', baseUrl: liteLLMOrigin } as const
type Check = 'connection' | 'model'
type Result = { connected: boolean; passed?: boolean; error?: string; inputLimit?: number }

function routeStatus(list: ModelList): Result {
  if (!list.models.includes(gatewayAlias)) {
    return { connected: false, error: 'LiteLLM is reachable but the default route is missing. Check the gateway.' }
  }
  const limits = list.limits?.find(row => row.name === gatewayAlias)
  return { connected: true, inputLimit: limits?.maxInputTokens }
}

function useGatewayChecks() {
  const [result, setResult] = useState<Result>({ connected: false })
  const [busy, setBusy] = useState<Check>()

  async function check(step: Check) {
    setBusy(step)
    const previous = step === 'connection' ? { connected: false } : result
    setResult({ ...previous, passed: false, error: undefined })
    try {
      if (step === 'connection') {
        setResult(routeStatus(await discoverModels(gateway)))
      } else {
        const response = await testModel({ ...gateway, model: gatewayAlias })
        setResult({ ...previous, passed: response.ok, error: undefined })
      }
    } catch (failure) {
      const error = failure instanceof ApiError ? failure.message : 'Couldn’t reach Aurvenik. Try again.'
      setResult({ connected: false, error })
    } finally {
      setBusy(undefined)
    }
  }
  return { result, busy, check }
}

function Feedback({ result }: { result: Result }) {
  if (result.error) return <p role="alert">{result.error}</p>
  if (!result.connected) return null
  return <p className="gateway-success" role="status">
    <CheckCircle2 size={17}/>
    {result.passed ? 'Model passed the sample sales question.' : 'Default route available'}
    {!result.passed && result.inputLimit && ' · ' + result.inputLimit.toLocaleString('en-IN') + ' input tokens'}
  </p>
}

export function LiteLLM() {
  const { result, busy, check } = useGatewayChecks()
  return <>
    <div className="gateway-location">
      <h3>Local gateway</h3>
      <code>{liteLLMOrigin}</code>
      <p>Server key file <code>~/.config/ai-stack/lan-litellm-key</code></p>
    </div>
    <div className="gateway-checks">
      <h3>Default route</h3>
      <p>LiteLLM chooses the model for <code>default</code>. The test sends a sample question without sales data.</p>
      <div className="gateway-buttons">
        <button className="secondary" type="button" onClick={() => check('connection')} disabled={!!busy}>
          {busy === 'connection' ? <><LoaderCircle className="animate-spin" size={16}/>Connecting…</> : 'Test connection'}
        </button>
        <button className="secondary" type="button" onClick={() => check('model')} disabled={!result.connected || !!busy}>
          {busy === 'model' ? <><LoaderCircle className="animate-spin" size={16}/>Testing…</> : 'Test model'}
        </button>
      </div>
      <Feedback result={result}/>
    </div>
  </>
}
