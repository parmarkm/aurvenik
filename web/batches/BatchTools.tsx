import type { AdviceRequest } from '../../shared/advice/prompt'
import { useState } from 'react'
import { AISettingsButton } from '../AISettingsButton'
import { usePermission } from '../StaffGate'
import { AdviceEntry } from './AdviceEntry'
import { BatchPrompt } from './BatchPrompt'
import type { Controls } from './Batches'
import { available } from './model'
import { RecipeSetup } from './Planner'
import type { useTicket } from './useTicket'

type Props = {
  state: Controls; enabled: boolean; settings: () => void; openRecipes?: () => void
  idle: boolean; lookup: ReturnType<typeof useTicket>['lookup']; focus: () => void
}

export function BatchTools({ state, enabled, settings, idle, lookup, focus, openRecipes }: Props) {
  const { data, book, ai, open, save } = state
  const produce = usePermission('production')
  const [selection, select] = useState<AdviceRequest>()
  const advise = (request: AdviceRequest = {}) => { state.reset(); select(request) }
  if (!data || !book) return null
  return <>
    {produce && idle && !save.pending && !state.purchase.editor &&
      <AdviceEntry selection={selection} data={data} close={() => select(undefined)} enabled={enabled} openRecipes={openRecipes}
        open={() => advise()} draft={advice => open(undefined, advice)} warn={save.warn}/>}
    {produce && !available(data).length && <RecipeSetup openRecipes={openRecipes}/>}
    {ai && !save.pending && (enabled ? <BatchPrompt advice={produce ? advise : undefined} showProducts={() => { state.reset(); state.refresh() }}
      lookup={lookup} plans={book.plans} showQueue={focus}
      data={data} open={produce ? open : undefined} purchase={state.purchase}/> : <div className="order-ai setup-ai">
      <p>Enable AI to describe a batch.</p><AISettingsButton open={settings}/>
    </div>)}
  </>
}
