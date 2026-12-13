import { useLayoutEffect, useRef, useState } from 'react'
import { ApiError, reviewBatch } from '../api'
import { Prompt } from '../Prompt'
import { snapshot, type Basis, type Suggestion } from './model'

type Props = { data: Basis; open: (suggestion: Suggestion) => void }

function accept({ data, open }: Props, suggestion: Suggestion, warn: (message: string) => void) {
  try {
    snapshot(data, suggestion)
    open(suggestion)
  } catch { warn('The date, menu or recipe changed. Refresh batches and ask again.') }
}

function useSuggestion(props: Props) {
  const current = useRef(0)
  const [text, set] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  useLayoutEffect(() => () => { current.current++ }, [])
  function change(value: string) {
    current.current++
    set(value)
    wait(false)
    warn('')
  }
  async function submit(instructions: string) {
    const id = ++current.current
    wait(true)
    warn('')
    try {
      const result = await reviewBatch(instructions)
      if (current.current === id) accept(props, result, warn)
    } catch (err) {
      if (current.current === id) warn(err instanceof ApiError ? err.message : 'AI unavailable. Plan manually or retry.')
    } finally { if (current.current === id) wait(false) }
  }
  return { text, busy, error, change, submit }
}

export function BatchPrompt(props: Props) {
  const { text, busy, error, change, submit } = useSuggestion(props)
  return <div className="order-ai">
    <Prompt task="batch" label="Batch instructions" value={text} busy={busy} change={change}
      submit={submit} placeholder="Plan 10 bread packets, mfg today, exp +7 days" action="Review suggestion"/>
    <p>Review the packet count and dates. This step only prepares a plan.</p>
    {error && <p role="alert">{error}</p>}
  </div>
}
