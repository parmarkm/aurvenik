import { useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import type { Recipe, RecipeEdit } from '../../shared/recipes'
import { ApiError, saveRecipe } from '../api'
import { Modal } from '../Modal'
import { PackagingPreview } from './Packaging'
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
      {change.ingredients.map(({ name, grams }) => <li key={name}><b>{name}</b><span>{grams} g</span></li>)}
    </ul>
  }
  if (change.action === 'packaging') {
    return <PackagingPreview before={editor.recipe?.packaging} after={change.packaging}/>
  }
  if (change.action === 'yield') return <p>Recipe yield · {editor.recipe?.yieldUnits ?? 'Not set'} → {change.units} finished units</p>
  const ingredient = editor.recipe?.ingredients.find(item => item.id === change.ingredientId)
  return <div className="recipe-before">
    <b>{ingredient?.name}</b>
    <span>{change.expectedGrams} g <ArrowRight size={17}/> <strong>{change.grams} g</strong></span>
  </div>
}

type Actions = { busy: boolean; retry: boolean; edit?: RecipeEdit; back: () => void; send: () => void }

function Buttons({ busy, retry, edit, back, send }: Actions) {
  const label = edit && edit.change.action !== 'create' ? 'Save change' : 'Save recipe'
  return <div className="actions">
    <button type="button" className="secondary" disabled={busy} onClick={back}>
      {edit && !retry ? 'Back' : 'Cancel'}
    </button>
    {edit ? <button type="button" className="primary" disabled={busy} onClick={send}>
      {busy ? 'Saving…' : retry ? 'Retry save' : label}
    </button> : <button type="button" className="primary" onClick={send}>Review recipe</button>}
  </div>
}

function useEditor({ editor, saved, close }: Props) {
  const [edit, approve] = useState<RecipeEdit>()
  const [draft, set] = useState(editor.draft)
  const { send, busy, error, warn, retry } = useSave(saved)
  function submit() {
    if (edit) return void send(edit)
    try { approve(review(editor, draft)) }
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

const titles = { yield: 'Set recipe yield', set: 'Change weight', create: 'New recipe', packaging: 'Edit packaging' }

export function RecipeEditor(props: Props) {
  const { editor, close } = props
  const { edit, draft, update, busy, error, retry, back, submit } = useEditor(props)
  const title = titles[draft.action]
  return <Modal title={edit ? 'Review recipe' : title} close={busy ? undefined : close}>
    <div className="recipe-editor">
      <h3>{editor.product.name}</h3>
      {editor.ai && (draft.action === 'create' || draft.action === 'set') && <p className="recipe-notice">Unverified AI suggestion. Have your kitchen check every ingredient and weight.</p>}
      {edit ? <Preview editor={editor} change={edit.change}/> : <Ingredients draft={draft} update={update}/>}
      {error && <p role="alert">{error}</p>}
      <Buttons busy={busy} retry={retry} edit={edit} back={back} send={submit}/>
    </div>
  </Modal>
}
