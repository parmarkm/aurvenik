import { useLayoutEffect, useRef, useState } from 'react'
import { browsePrompt } from '../../shared/browsePrompt'
import { ApiError, reviewRecipe } from '../api'
import { Prompt } from '../Prompt'
import type { Proposal } from './draft'

type Props = { open: (proposal: Proposal) => void; lookup: (name: string) => boolean }

function accept(open: Props['open'], proposal: Proposal, warn: (message: string) => void) {
  try { open(proposal) }
  catch { warn('The menu or recipe changed. Refresh recipes and ask again.') }
}

function useSuggestion(open: Props['open']) {
  const request = useRef(0)
  const [text, set] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  useLayoutEffect(() => () => { request.current++ }, [])
  function change(value: string) {
    request.current++
    set(value)
    wait(false)
    warn('')
  }
  async function propose(instructions: string) {
    const id = ++request.current
    wait(true)
    warn('')
    try {
      const proposal = await reviewRecipe(instructions)
      if (request.current === id) accept(open, proposal, warn)
    } catch (err) {
      if (request.current === id) warn(err instanceof ApiError ? err.message : 'AI unavailable. Edit manually or retry.')
    } finally { if (request.current === id) wait(false) }
  }
  return { text, busy, error, warn, propose, change }
}

export function RecipePrompt({ open, lookup }: Props) {
  const { text, busy, error, warn, propose, change } = useSuggestion(open)
  function submit(instructions: string) {
    const browse = browsePrompt(instructions)
    if (browse?.task !== 'recipe') return void propose(instructions)
    if (!lookup(browse.product)) warn('Use the full name of one available menu item.')
  }
  return <div className="order-ai">
    <Prompt task="recipe" label="Recipe instructions" value={text} busy={busy} submit={submit} change={change}
      placeholder="Change Egg in Pineapple Cake from 250g to 300g" action="Review suggestion"/>
    <p>Try “Show recipe for Pineapple Cake” or “Generate a recipe for Butter Croissant for 6 units”.</p>
    <p>For packaging, try “Set packaging for Sourdough Loaf to 1 Bread bag per unit”.</p>
    {error && <p role="alert">{error}</p>}
  </div>
}
