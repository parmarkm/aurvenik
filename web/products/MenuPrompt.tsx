import { useEffect, useRef, useState } from 'react'
import { browsePrompt, type BrowsePrompt } from '../../shared/browsePrompt'
import { ApiError, reviewItem } from '../api'
import { Prompt } from '../Prompt'
import type { Item } from './editor'

type Props = {
  revision: number
  open: (item: Item) => void
  lookup: (query: Extract<BrowsePrompt, { task: 'menu' }>) => void
}

function useProposal({ revision, open }: Pick<Props, 'revision' | 'open'>) {
  const [text, set] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const request = useRef(0)
  useEffect(() => () => { request.current++ }, [])
  function change(value: string) {
    request.current++
    set(value)
    wait(false)
    warn('')
  }
  async function propose(instructions: string) {
    const id = ++request.current
    wait(true)
    try {
      const proposal = await reviewItem(instructions, revision)
      if (request.current === id) open(proposal)
    } catch (err) {
      if (request.current === id) warn(err instanceof ApiError ? err.message : 'AI unavailable. Edit manually or retry.')
    } finally { if (request.current === id) wait(false) }
  }
  return { text, busy, error, change, propose }
}

export function MenuPrompt({ lookup, ...editor }: Props) {
  const { propose, ...state } = useProposal(editor)
  function submit(instructions: string) {
    const browse = browsePrompt(instructions)
    if (browse?.task === 'menu') return lookup(browse)
    void propose(instructions)
  }
  return <RequestBox {...state} submit={submit}/>
}

type Request = { text: string; busy: boolean; error: string; change: (s: string) => void; submit: (text: string) => void }

function RequestBox({ text, busy, error, change, submit }: Request) {
  return <div className="order-ai">
    <Prompt task="menu" label="Menu instructions" placeholder="Add Mango Tart in Desserts for ₹95"
      action="Review change" value={text} busy={busy} change={change} submit={submit}/>
    <p>Try “Show archived menu items” or “Set Cappuccino to ₹130”. Review changes before saving.</p>
    {error && <p role="alert">{error}</p>}
  </div>
}
