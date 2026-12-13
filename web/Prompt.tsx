import type { AssistantTask } from '../shared/tasks'
import { usePromptRoute } from './PromptRoute'
import { LoaderCircle, Sparkles } from 'lucide-react'
import './prompt.css'

type Props = {
  task: AssistantTask
  label: string
  placeholder: string
  value: string
  busy: boolean
  submit: (text: string) => void
  change: (value: string) => void
  action: string
}

export function Prompt(props: Props) {
  const { label, placeholder, value, busy, submit, change, action } = props
  usePromptRoute(props)
  return <form className="prompt" onSubmit={event => {
    event.preventDefault()
    if (value.trim() && !busy) submit(value)
  }}>
    <div>
      <Sparkles size={18}/>
      <input aria-label={label} autoFocus maxLength={500} value={value}
        onChange={e => change(e.target.value)} placeholder={placeholder}/>
    </div>
    <button className="primary" disabled={busy || !value.trim()}>
      {busy ? <><LoaderCircle className="animate-spin" size={17}/>Checking…</> : action}
    </button>
  </form>
}
