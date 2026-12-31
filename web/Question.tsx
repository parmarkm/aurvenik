import { privateMemberInput } from '../shared/memberPrompt'
import { useRef, useState, type RefObject } from 'react'
import { ArrowUp, Barcode, BookOpen, Bookmark, ChefHat, Coffee, CookingPot, Package, Pencil, Sparkles } from 'lucide-react'
import { PromptLibrary } from './PromptLibrary'
import { evaluations, type EvaluationId } from '../shared/evaluations'
import { usePermission, useStaff } from './StaffGate'
import { allowsTask } from '../shared/tasks'
import './question.css'

type Props = { enabled?: boolean; busy: boolean; ask: (text: string) => void; answered: boolean }
type Editor = { input: RefObject<HTMLTextAreaElement | null>; text: string; change: (text: string) => void; busy: boolean }

const examples = [
  ['order', Coffee], ['correct', Pencil], ['hold', Bookmark], ['kitchen', ChefHat],
  ['menu', BookOpen], ['barcode', Barcode], ['recipe', CookingPot], ['batch', Package],
] as const

const lookups = [
  ['Total sales', 'What are today’s sales?'],
  ['Sales by product', 'Show today’s sales by product'],
  ['Last receipt', 'Show the latest receipt'],
  ['Last invoice', 'Show the latest invoice'],
]

function Message({ input, text, change, busy }: Editor) {
  return <div className="question">
    <Sparkles size={19}/>
    <textarea ref={input} autoComplete="off" rows={3} aria-label="AI request" maxLength={500} value={text} disabled={busy}
      placeholder="Ask a question or describe a task…" onChange={event => { event.target.setCustomValidity(''); change(event.target.value) }}
      onKeyDown={event => {
        if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
        event.preventDefault()
        if (!event.repeat) event.currentTarget.form?.requestSubmit()
      }}/>
    <button aria-label="Ask" disabled={busy || !text.trim()}><ArrowUp size={20}/></button>
  </div>
}

function example(id: EvaluationId) {
  const sample = evaluations.find(sample => sample.id === id)!
  if (id === 'hold') return { ...sample, prompt: 'Hold this order as Table 4' }
  return sample
}

function Examples({ input, change, busy, enabled }: Omit<Editor, 'text'> & { enabled: boolean }) {
  const role = useStaff().user?.role
  const production = usePermission('production')
  function choose(prompt: string) {
    input.current?.setCustomValidity('')
    change(prompt)
    input.current?.focus()
    input.current?.scrollIntoView({ block: 'nearest' })
  }
  return <>{enabled && <fieldset disabled={busy} className="ai-examples">
    <legend>Start with an example</legend>
    <div>{examples.map(([id, Icon]) => {
      const task = id === 'barcode' ? 'menu' : id === 'correct' ? 'order' : id === 'kitchen' ? 'hold' : id
      if (!allowsTask(role, task) || (task === 'batch' && !production)) return null
      const { title, prompt } = example(id)
      return <button key={id} type="button" onClick={() => choose(prompt)}>
        <Icon size={16}/>{title}
      </button>
    })}</div>
  </fieldset>}<PromptLibrary choose={choose} busy={busy} enabled={enabled}/></>
}

function privateRequest(prompt: string, input: HTMLTextAreaElement | null) {
  if (!privateMemberInput(prompt)) return false
  input?.setCustomValidity('Choose Member on the counter. Keep private details out of AI prompts.')
  input?.reportValidity()
  return true
}

export function Question({ busy, ask, answered, enabled = true }: Props) {
  const [text, change] = useState('')
  const counter = usePermission('counter')
  const input = useRef<HTMLTextAreaElement>(null)
  function send(prompt: string) {
    if (busy || !prompt.trim()) return
    if (privateRequest(prompt, input.current)) return
    change(prompt)
    ask(prompt)
  }
  return <form className="ai-question" onSubmit={event => { event.preventDefault(); send(text) }}>
    <Message input={input} text={text} change={change} busy={busy}/>
    {counter && enabled && <div className="sales-prompts">
      {lookups.map(([label, prompt]) =>
        <button type="button" key={label} disabled={busy} onClick={() => send(prompt)}>{label}</button>)}
    </div>}
    {!answered && <div className="sales-prompts">
      <button type="button" disabled={busy} onClick={() => send('Summarize dashboard')}>Shift summary</button>
      {counter && !enabled && <button type="button" disabled={busy} onClick={() => send('Summarize sales')}>Sales summary</button>}
    </div>}
    {!answered && <Examples enabled={enabled} input={input} change={change} busy={busy}/>}
  </form>
}
