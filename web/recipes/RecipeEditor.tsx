import { useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import type { Recipe, RecipeEdit } from '../../shared/recipes'
import { ApiError, saveRecipe } from '../api'
import { Modal } from '../Modal'
import { resolveRecipe } from './materials'
import { StockReference, useRecipeStock } from './RecipeStock'
import { PackagingPreview } from './Packaging'
import { proposedRecipe } from './portion'
import { Preparation, RecipeUse } from './RecipeUse'
import { Ingredients } from './Ingredients'
import { review, type Editor } from './draft'
import './editor.css'

type Props = { editor: Editor; close: () => void; saved: (recipe: Recipe, retry: boolean) => void }

function useSave(saved: Props['saved']) {
  const lock = useRef(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [retry, remember] = useState(false)
  async function send(edit: RecipeEdit) {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    try { saved(await saveRecipe(edit), retry) }
    catch (err) {
      const rejected = err instanceof ApiError && err.status < 500
      remember(!rejected)
      warn(rejected ? err.message : 'Save unconfirmed. Retry the same save or close and refresh recipes.')
    } finally {
      lock.current = false
      wait(false)
    }
  }
  return { send, busy, error, warn, retry }
}

function Preview({ change, editor }: { change: RecipeEdit['change']; editor: Editor }) {
  if (change.action === 'create') {
    return <ul className="recipe-preview">
      {change.ingredients.map(({ name, grams }) => <li key={name}>
        <div className="recipe-material"><b>{name}</b><StockReference name={name} kind="ingredient"/></div>
        <span>{grams} g</span>
      </li>)}
    </ul>
  }
  if (change.action === 'packaging') {
    return <PackagingPreview before={editor.recipe?.packaging} after={change.packaging}/>
  }
  if (change.action === 'yield') return <p>
    Recipe yield · {editor.recipe?.yieldUnits ?? 'Not set'} → {change.units} finished {change.units === 1 ? 'unit' : 'units'}
  </p>
  const ingredient = editor.recipe?.ingredients.find(item => item.id === change.ingredientId)
  return <div className="recipe-before">
    {ingredient && <div className="recipe-material">
      <b>{ingredient.name}</b><StockReference name={ingredient.name} kind="ingredient"/>
    </div>}
    <span>{change.expectedGrams} g <ArrowRight size={17}/> <strong>{change.grams} g</strong></span>
  </div>
}

function Review({ edit, editor }: { edit: RecipeEdit; editor: Editor }) {
  const recipe = proposedRecipe(editor.recipe, edit.change)
  const cafe = editor.product.stockMode === 'made-to-order'
  return <>
    {edit.change.action === 'create' && recipe?.yieldUnits &&
      <p>Recipe yield · <strong>{recipe.yieldUnits} finished {recipe.yieldUnits === 1 ? 'unit' : 'units'}</strong></p>}
    <Preview editor={editor} change={edit.change}/>
    {recipe && <RecipeUse recipe={recipe} cafe={cafe}/>}
    <p className="recipe-picker-help">Saving leaves stock unchanged. {cafe ? 'Changes apply at checkout.' : 'Changes apply to new batch plans.'}</p>
  </>
}

type Actions = { checking: boolean; busy: boolean; retry: boolean; edit?: RecipeEdit; back: () => void; send: () => void }

function Buttons({ checking, busy, retry, edit, back, send }: Actions) {
  const label = edit && edit.change.action !== 'create' ? 'Save change' : 'Save recipe'
  return <div className="actions">
    <button type="button" className="secondary" disabled={busy} onClick={back}>
      {edit && !retry ? 'Back' : 'Cancel'}
    </button>
    {edit ? <button type="button" className="primary" disabled={busy} onClick={send}>
      {busy ? 'Saving…' : retry ? 'Retry save' : label}
    </button> : <button type="button" className="primary" disabled={checking} onClick={send}>Review recipe</button>}
  </div>
}

function useEditor({ editor, saved, close }: Props) {
  const { items } = useRecipeStock()
  const [edit, approve] = useState<RecipeEdit>()
  const [draft, set] = useState(editor.draft)
  const { send, busy, error, warn, retry } = useSave(saved)
  function submit() {
    if (edit) return void send(edit)
    warn('')
    try { approve(review(editor, resolveRecipe(draft, items))) }
    catch (err) { warn(err instanceof Error ? err.message : 'Check ingredient details.') }
  }
  function back() {
    if (!edit || retry) return close()
    warn('')
    approve(undefined)
  }
  const update = (next: typeof draft) => { set(next); warn('') }
  return { edit, draft, update, busy, error, retry, back, submit }
}

function PickerHelp() {
  const { loading, failed } = useRecipeStock()
  if (loading) return <p className="recipe-picker-help">Loading material codes…</p>
  if (failed) return <p className="recipe-notice">Material list unavailable. Use full ingredient and packaging names.</p>
  return <p className="recipe-picker-help">Search Inventory management by name or code, scan a GTIN or enter a new name.</p>
}

const titles = { yield: 'Set recipe yield', set: 'Change weight', create: 'New recipe', packaging: 'Edit packaging' }

export function RecipeEditor(props: Props) {
  const { editor, close } = props
  const { edit, draft, update, busy, error, retry, back, submit } = useEditor(props)
  const title = titles[draft.action]
  const cafe = editor.product.stockMode === 'made-to-order'
  const { loading } = useRecipeStock()
  const picking = !edit && (draft.action === 'create' || draft.action === 'packaging')
  return <Modal title={edit ? 'Review recipe' : title} close={busy ? undefined : close}>
    <div className="recipe-editor">
      <div><Preparation cafe={cafe}/><h3>{editor.product.name}</h3></div>
      {editor.ai && (draft.action === 'create' || draft.action === 'set') && <p className="recipe-notice">Unverified AI suggestion. Check the yield, ingredients and weights.</p>}
      {picking && <PickerHelp/>}
      {edit ? <Review editor={editor} edit={edit}/> : <Ingredients draft={draft} update={update} cafe={cafe}/>}
      {error && <p role="alert">{error}</p>}
      <Buttons checking={picking && loading} busy={busy} retry={retry} edit={edit} back={back} send={submit}/>
    </div>
  </Modal>
}
