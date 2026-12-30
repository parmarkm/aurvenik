import { useEffect, useRef, useState } from 'react'
import type { Recipe } from '../../shared/recipes'
import type { SaleApproval, SaleDecision, SaleReview } from '../../shared/recipes/approval'
import type { salePrompt } from '../../shared/recipes/salePrompt'
import { ApiError, readSaleRecipeApproval, setSaleRecipeApproval } from '../api'
import { Modal } from '../Modal'
import { newId } from '../operation'
import { useStaff } from '../StaffGate'

type Mode = NonNullable<ReturnType<typeof salePrompt>>['action']
export type Selection = { input: SaleReview; mode: Mode }
type Props = { selection: Selection; close: () => void }

export function useSelection(menuRevision: number, choose: (id: string) => void) {
  const [sale, review] = useState<Selection>()
  function inspect(recipe: Recipe, mode: Selection['mode'] = 'review') {
    choose(recipe.productId)
    review({ input: { version: 1, productId: recipe.productId, menuRevision, recipeRevision: recipe.revision }, mode })
  }
  return { sale, review, inspect }
}

function Summary({ view }: { view: SaleApproval }) {
  const { recipe, name, state, history } = view
  return <>
    <div className="recipe-before"><strong>{name}</strong>Version {recipe.revision} · {state}</div>
    <p>Yield · {recipe.yieldUnits ?? 'Missing'} · Product {view.productId}</p>
    <ul className="recipe-preview">
      {recipe.ingredients.map(i => <li key={i.id}>{i.name}<span>{i.grams} g</span></li>)}
      {recipe.packaging?.map(i => <li key={i.name}>{i.name}<span>{i.units} per serving</span></li>)}
    </ul>
    {!recipe.packaging?.length && <p>No packaging listed.</p>}
    <p className="recipe-picker-help">Applies across this installation. Any recipe edit requires a new approval.
      New sales and open orders require current approval before payment.</p>
    {view.issue && <p className="recipe-notice">{view.issue}</p>}
    {state === 'stale' && !view.issue && <p className="recipe-notice">The previous decision covered an earlier version. Review this version separately.</p>}
    {!!history.length && <details><summary>Decision history ({history.length})</summary>
      {history.map(item => <p key={item.operationId}>#{item.decisionRevision} · Version {item.recipeRevision} · {item.target} by {item.actor}
        {' · '}{new Date(item.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
        {item.reason && ' · ' + item.reason}</p>)}
    </details>}
  </>
}

function useDecision(refresh: () => void) {
  const lock = useRef(false)
  const [busy, wait] = useState(false)
  const [retry, keep] = useState<SaleDecision>()
  const [error, warn] = useState('')
  async function send(command: SaleDecision) {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    try {
      await setSaleRecipeApproval(retry ?? command)
      refresh()
    } catch (error) {
      if (error instanceof ApiError && error.status < 500) {
        keep(undefined)
        warn(error.message)
      } else {
        keep(retry ?? command)
        warn('Decision unconfirmed. Retry this same decision or close and check decision history.')
      }
    } finally { lock.current = false; wait(false) }
  }
  return { send, busy, retry, error }
}

type Action = Props & { view: SaleApproval; refresh: () => void }

function useConfirmation({ view, selection, refresh }: Action) {
  const { user } = useStaff()
  const { send, busy, retry, error } = useDecision(refresh)
  const [mode, set] = useState(selection.mode)
  const [reason, explain] = useState('')
  const [checked, confirm] = useState(false)
  const tracked = !!view.recipe.packaging?.length
  const last = view.history[0]
  const active = last?.target === 'approved' && last.recipeRevision === view.recipeRevision
  const target: Mode = active ? 'withdraw' : 'approve'
  const eligible = user?.role === 'admin' && (active || !view.issue)
  function submit() {
    const base = { ...selection.input, installationId: view.installationId, decisionRevision: view.decisionRevision,
      confirmed: true as const, operationId: newId() }
    void send(active ? { ...base, target: 'revoked', reason } :
      { ...base, target: 'approved', packaging: tracked ? 'tracked' : 'none' })
  }
  return { active, mode, set, eligible, reason, explain, checked, confirm, tracked, busy, retry, error, submit, target }
}

type Form = ReturnType<typeof useConfirmation>

function Choice({ active, reason, explain, busy, retry, checked, confirm, tracked }: Form) {
  return active ? <>
    <p>Withdrawal removes this version’s clearance. It cannot reverse a settled sale.</p>
    <label>Withdrawal reason<input value={reason} maxLength={200} disabled={busy || !!retry}
      onChange={e => explain(e.target.value)}/></label>
  </> : <label className="sale-packaging">
    <input type="checkbox" checked={checked} disabled={busy || !!retry} onChange={e => confirm(e.target.checked)}/>
    {tracked ? 'Confirm the listed packaging per serving' : 'None required'}
  </label>
}

function Decision(props: Action) {
  const { view, close } = props
  const form = useConfirmation(props)
  const { active, mode, set, eligible, reason, checked, busy, retry, error, submit, target } = form
  return <Modal title="Sale review" close={busy ? undefined : close}>
    <div className="recipe-editor">
      <Summary view={view}/>
      {eligible && mode === target && <Choice {...form}/>}
      {mode !== 'review' && mode !== target && <p role="status">This decision is unavailable for the current version.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button className="secondary" onClick={close} disabled={busy}>Cancel</button>
        {eligible && mode === 'review' && <button className="primary" onClick={() => set(target)}>
          {active ? 'Withdraw clearance' : 'Review for sale'}</button>}
        {eligible && mode === target && <button className="primary" onClick={submit}
          disabled={busy || (active ? !reason.trim() : !checked)}>
          {busy ? 'Saving…' : retry ? 'Retry decision' : active ? 'Confirm withdrawal' : 'Confirm approval'}</button>}
      </div>
    </div>
  </Modal>
}

export function SaleReviewDialog({ selection, close }: Props) {
  const [view, show] = useState<SaleApproval>()
  const [error, warn] = useState('')
  const [updated, load] = useState(false)
  useEffect(() => {
    let active = true
    readSaleRecipeApproval(selection.input).then(value => { if (active) show(value) })
      .catch(e => { if (active) warn(e instanceof ApiError ? e.message : 'Review unavailable. Refresh recipes and try again.') })
    return () => { active = false }
  }, [selection, updated])
  if (view && !updated) return <Decision {...{ view, selection, close }} refresh={() => { show(undefined); load(true) }}/>
  return <Modal title="Sale review" close={close}>
    {error ? <p role="alert">{error}</p> : !view ? <p role="status">Checking the current recipe…</p> :
      <div className="recipe-editor"><p role="status">Decision recorded. Latest status shown below.</p>
        <Summary view={view}/><button className="primary" onClick={close}>Done</button></div>}
  </Modal>
}
