import type { AdviceDraft } from './AdviceEntry'
import { getAdvice } from '../api/advice'
import { useState } from 'react'
import type { BatchInput } from '../../shared/batches'
import { Modal } from '../Modal'
import { batchQuantityIssue } from '../../shared/recipeYield'
import { RecipeQuantity, RunSummary } from './RecipeQuantity'
import { PlanDetails } from './PlanDetails'
import { available, displayDate, minimumDraft, planDraft, review, type Basis, type Draft, type Review, type Suggestion } from './model'

type Props = {
  data: Basis
  suggestion?: Suggestion
  advice?: AdviceDraft
  openRecipes?: () => void
  startProductId?: string
  close: () => void
  save: (input: BatchInput) => void
  saving: boolean
}

type Fields = Pick<Props, 'data' | 'openRecipes'> & {
  draft: Draft; update: (change: Partial<Draft>) => void; error: string
}

function PlanFields({ data, draft, update, openRecipes, error }: Fields) {
  const size = data.recipes.find(recipe => recipe.productId === draft.productId)?.yieldUnits
  const units = Number(draft.quantity)
  const issue = size && units > 0 ? batchQuantityIssue(units, size) : undefined
  return <div className="batch-fields">
    <label>Menu item
      <select aria-label="Menu item" value={draft.productId} onChange={event => update(minimumDraft(data, event.target.value))}>
        <option value="">Choose a bakery item with a recipe</option>
        {available(data).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    {!draft.productId && <p>Plan bakery products here. Café items made to order use stock at checkout.</p>}
    <div className="batch-run-fields">
      <RecipeQuantity label="Packets" units={draft.quantity} yieldUnits={size} issue={issue} change={quantity => update({ quantity })}/>
      <label>Expiry after (days)
        <input inputMode="numeric" placeholder="1–365" value={draft.days} onChange={event => update({ days: event.target.value })}/>
      </label>
    </div>
    {size && <RunSummary quantity={units} size={size}/>}
    {issue && !error && <p className="batch-error" role="alert">{issue}</p>}
    {draft.productId && !size && <RecipeSetup openRecipes={openRecipes} missingYield/>}
    <p>Planned manufacture · {displayDate(data.today)} (IST)</p>
    <p>Use a shelf life verified by your business.</p>
  </div>
}

export function RecipeSetup({ openRecipes, missingYield }: Pick<Props, 'openRecipes'> & { missingYield?: boolean }) {
  return <section className="batch-setup">
    <p>{missingYield ? 'Set the yield in Recipes so the bakery can deduct the right quantities.' :
      'Choose a bakery product and save its recipe and yield to start planning.'}</p>
    {openRecipes && <button type="button" className="secondary" onClick={openRecipes}>Open Recipes</button>}
  </section>
}

async function recheck(advice: AdviceDraft | undefined, draft: Draft) {
  if (!advice || advice.productId !== draft.productId) return
  const latest = await getAdvice(advice.scenario)
  if (latest.revision !== advice.revision) {
    throw new Error('Sales, stock or plans changed. Close this draft and reopen Production advice.')
  }
}

function useDraft({ data, suggestion, startProductId, advice }: Props) {
  const [draft, set] = useState(() => advice
    ? { productId: advice.productId, quantity: String(advice.quantity), days: '' }
    : planDraft(data, suggestion, startProductId))
  const [preview, show] = useState<Review>()
  const [checking, wait] = useState(false)
  const [error, warn] = useState('')
  function update(change: Partial<Draft>) {
    set({ ...draft, ...change })
    warn('')
  }
  async function check() {
    wait(true)
    warn('')
    try {
      await recheck(advice, draft)
      show(await review(data, draft))
    } catch (err) { warn(err instanceof Error ? err.message : 'Check the plan and retry.') }
    finally { wait(false) }
  }
  return { preview, draft, update, checking, check, error, back: () => show(undefined) }
}

export function Planner(props: Props) {
  const { data, close, save, saving } = props
  const { preview, draft, update, checking, check, error, back } = useDraft(props)
  const busy = checking || saving
  const missing = !!draft.productId && !data.recipes.find(recipe => recipe.productId === draft.productId)?.yieldUnits
  return <Modal title={preview ? 'Review plan' : 'Plan batch'} close={busy ? undefined : close}>
    {preview ? <PlanDetails details={preview.details}/> :
      <fieldset disabled={busy} className="min-w-0">
        <PlanFields data={data} draft={draft} update={update} openRecipes={props.openRecipes} error={error}/>
      </fieldset>}
    {error && <p className="batch-error" role="alert">{error}</p>}
    <p className="batch-note">Saving creates a plan only. Production, labels and stock stay unchanged.</p>
    <div className="actions">
      <button className="secondary" onClick={preview ? back : close} disabled={busy}>{preview ? 'Back' : 'Cancel'}</button>
      {preview ? <button key="save" className="primary" disabled={busy} onClick={() => save(preview.input)}>
        {saving ? 'Saving…' : 'Save plan'}
      </button> : <button key="check" className="primary" onClick={check} disabled={busy || missing}>
        {checking ? 'Checking…' : 'Review plan'}
      </button>}
    </div>
  </Modal>
}
