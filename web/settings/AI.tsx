import { defaultSettings, gatewayAlias, liteLLMOrigin, type Settings } from '../../shared/settings'
import { LiteLLM } from './LiteLLM'
import { Ollama } from './Ollama'
import { Switch } from './Switch'
import './ai.css'

type AISettings = Settings['ai']
type Props = { value: AISettings; saved: AISettings; change: (value: AISettings) => void }

function Provider({ value, saved, change }: Props) {
  const gateway = value.provider === 'litellm'
  function select(useGateway: boolean) {
    if (gateway === useGateway) return
    const target: AISettings = useGateway
      ? { provider: 'litellm', baseUrl: liteLLMOrigin, model: gatewayAlias, enabled: false }
      : defaultSettings.ai
    const config = (saved.provider === 'litellm') === useGateway ? saved : target
    change({ ...config, enabled: value.enabled })
  }
  return <div className="provider-selector">
    <h3>AI provider</h3>
    <div role="group" aria-label="AI provider">
      <button type="button" aria-pressed={!gateway} onClick={() => select(false)}>Ollama</button>
      <button type="button" aria-pressed={gateway} onClick={() => select(true)}>LiteLLM</button>
    </div>
  </div>
}

export function AI(props: Props) {
  const { value, change } = props
  return <>
    <div><h2>AI assistant</h2><p>Ask about today’s sales and order count. Aurvenik calculates the figures locally.</p></div>
    <Switch label="Enable AI" hint="You can check sales directly even with AI off."
      checked={value.enabled} toggle={() => change({ ...value, enabled: !value.enabled })}/>
    <Provider {...props}/>
    {value.provider === 'litellm' ? <LiteLLM/> : <Ollama value={value} change={change}/>}
  </>
}
