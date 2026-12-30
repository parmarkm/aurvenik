import { useLayoutEffect, useRef, useState } from 'react'
import { mentionsSaleReview, salePrompt } from '../../shared/recipes/salePrompt'
import { mentionsTrials, trialPrompt, type TrialIntent } from '../../shared/trialPrompt'
import { localOperation, permits } from '../../shared/operations'
import { assignedPrompt } from '../../shared/workforce/operations'
import { browsePrompt } from '../../shared/browsePrompt'
import { useStaff } from '../StaffGate'
import { ApiError, reviewRecipe } from '../api'
import { Prompt } from '../Prompt'
import type { Proposal } from './draft'

type Props = {
  sale?: (intent: NonNullable<ReturnType<typeof salePrompt>>) => boolean
  trial?: (hint: TrialIntent) => void; open: (proposal: Proposal) => void; lookup: (name: string) => boolean }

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

function useLocalAccess() {
  const { user, scope } = useStaff()
  return (text: string) => {
    const operation = localOperation(text)
    return !!operation && permits(user?.role, operation) &&
      assignedPrompt(user?.role, scope, operation, text)
  }
}

function saleRequest(
  text: string, sale: Props['sale'], allowed: (text: string) => boolean, warn: (message: string) => void,
) {
  const request = salePrompt(text)
  if (!request) return warn('Try “Show the sale review for Cappuccino”.')
  if (!allowed(text)) return warn('Your account cannot perform this operation.')
  if (!sale?.(request)) warn('Choose one saved recipe by its full menu name.')
}

export function RecipePrompt({ open, lookup, trial, sale }: Props) {
  const { text, busy, error, warn, propose, change } = useSuggestion(open)
  const allowed = useLocalAccess()
  function submit(instructions: string) {
    if (mentionsSaleReview(instructions)) return saleRequest(instructions, sale, allowed, warn)
    const intent = trialPrompt(instructions)
    if (intent && trial) {
      if (!allowed(instructions)) return warn('Your account cannot perform this operation.')
      return trial(intent)
    }
    if (mentionsTrials(instructions)) return warn('Choose one recipe development task. Try “Check my R04 upload”.')
    const browse = browsePrompt(instructions)
    if (browse?.task !== 'recipe') return void propose(instructions)
    if (!lookup(browse.product)) warn('Use the full name of one available menu item.')
  }
  return <div className="order-ai">
    <Prompt task="recipe" label="Recipe instructions" value={text} busy={busy} submit={submit} change={change}
      placeholder="Change Egg in Pineapple Cake from 250g to 300g" action="Review suggestion"/>
    <p>Try “Show recipe for Pineapple Cake” or “Generate a recipe for Butter Croissant for 6 units”.</p>
    <p>For packaging, try “Set packaging for Sourdough Loaf to 1 Bread bag per unit”.</p>
    <p>Try “Show the sale review for Cappuccino”.</p>
    {trial && allowed('Check my R04 upload') && <p>Try “Check my R04 upload” or “Start an eggless 500 g draft”.</p>}
    {error && <p role="alert">{error}</p>}
  </div>
}
