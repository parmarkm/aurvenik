import { privateMemberInput } from '../shared/memberPrompt'
import { customerPrompt, mentionsCustomer } from '../shared/customerPrompt'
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

function protectFields(input: HTMLInputElement, task: AssistantTask) {
  const text = input.value
  if (privateMemberInput(text)) {
    input.setCustomValidity('Choose Member on the counter. Keep private details out of AI prompts.')
    input.reportValidity()
    return false
  }
  if (!/\p{Nd}/u.test(text) || !mentionsCustomer(text) || (task === 'order' && customerPrompt(text))) return true
  input.setCustomValidity('Use Customer on the counter. Enter a verification code only in Verify phone.')
  input.reportValidity()
  return false
}

export function Prompt(props: Props) {
  const { label, placeholder, value, busy, submit, change, action } = props
  usePromptRoute(props)
  return <form className="prompt" onSubmit={event => {
    event.preventDefault()
    const input = event.currentTarget.querySelector('input')
    if (input && value.trim() && !busy && protectFields(input, props.task)) submit(value)
  }}>
    <div>
      <Sparkles size={18}/>
      <input autoComplete="off" aria-label={label} autoFocus maxLength={500} value={value}
        onChange={e => { e.target.setCustomValidity(''); change(e.target.value) }} placeholder={placeholder}/>
    </div>
    <button className="primary" disabled={busy || !value.trim()}>
      {busy ? <><LoaderCircle className="animate-spin" size={17}/>Checking…</> : action}
    </button>
  </form>
}
