import { useRef, useState, type FormEvent } from 'react'
import type { ProcurementInput, ProcurementRecord, SupplierDetails } from '../../../shared/procurement'
import { Modal } from '../../Modal'
import { newId } from '../../operation'
import { usePermission } from '../../StaffGate'
import { fields, lookupProfile, reviewSupplier, type SupplierInput } from './supplierDraft'
import type { Profile } from './directory'
import { TermsEditor, TermsReview } from './SupplierTerms'
import './suppliers.css'

type Props = {
  records: ProcurementRecord[]
  save: (input: ProcurementInput) => Promise<ProcurementRecord>
  name: string
  values?: SupplierDetails
  close: () => void
}

function Fields({ source, name, values }: { source?: Profile; name: string; values?: SupplierDetails }) {
  const initial = { ...source, ...values }
  return <fieldset className="supplier-fields">
    {fields.map(({ key, title, type, max }) => <label key={key} className="workspace-label">
      {title}
      <input name={key} className="workspace-control" type={type} maxLength={max}
        required={key === 'supplier'} readOnly={key === 'supplier' && !!source}
        defaultValue={initial[key] ?? (key === 'supplier' ? name : '')}/>
    </label>)}
    <label className="supplier-active">
      <input type="checkbox" name="active" defaultChecked={initial.active ?? true}/>Active supplier
    </label>
  </fieldset>
}

function Review({ input, source }: { input: SupplierInput; source?: Profile }) {
  return <>
    <dl className="supplier-facts">
      {fields.map(({ key, title }) => (input[key] || source?.[key]) && <div key={key}>
        <dt>{title}</dt><dd>{input[key] || 'Removed'}</dd>
      </div>)}
      <TermsReview input={input} source={source}/>
    </dl>
    {input.active ? <p className="workspace-status">Active for quotations, orders and invoices.</p> :
      <p className="workspace-error">Inactive suppliers cannot receive new orders, quotations or invoices.
        Deliveries against open orders will be blocked until reactivation. Bill history remains available.</p>}
  </>
}

function useConfirm({ save, close }: Props) {
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const lock = useRef(false)
  async function confirm(input: SupplierInput) {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    try {
      await save(input)
      close()
    } catch (cause) {
      warn(cause instanceof Error ? cause.message : 'Save unconfirmed. Retry the same details.')
    } finally {
      lock.current = false
      wait(false)
    }
  }
  return { busy, error, warn, confirm }
}

function Edit({ props, source }: { props: Props; source?: Profile }) {
  const [preview, show] = useState<SupplierInput>()
  const { busy, error, warn, confirm } = useConfirm(props)
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const draft = reviewSupplier(new FormData(event.currentTarget), source, props.records, newId())
    if (typeof draft === 'string') return warn(draft)
    warn('')
    show(draft)
  }
  return <Modal title={preview ? 'Review supplier' : source ? 'Edit supplier' : 'Add supplier'} close={busy ? undefined : props.close}>
    <div className="supplier-editor workspace-stack">
      <div hidden={!!preview}><form className="workspace-stack" onSubmit={review}>
        <p>{source ? 'The supplier name connects this profile to past purchases and cannot be changed.' :
          'Use the name on the invoice to link existing bills. All other fields are optional.'}</p>
        <Fields source={source} name={props.name} values={props.values}/>
        <TermsEditor source={{ ...source, ...props.values }}/>
        <button className="primary">Review supplier</button>
      </form></div>
      {preview && <Confirm input={preview} source={source} busy={busy} confirm={confirm}
        back={() => { show(undefined); warn('') }}/>}
      {error && <p className="workspace-error" role="alert">{error}</p>}
    </div>
  </Modal>
}

type ConfirmProps = Pick<ReturnType<typeof useConfirm>, 'busy' | 'confirm'> & {
  source?: Profile; input: SupplierInput; back: () => void
}

function Confirm({ source, input, busy, confirm, back }: ConfirmProps) {
  return <>
    <Review input={input} source={source}/>
    <div className="actions">
      <button className="secondary" disabled={busy} onClick={back}>Back</button>
      <button className="primary" disabled={busy} onClick={() => void confirm(input)}>
        {busy ? 'Saving…' : 'Confirm supplier'}
      </button>
    </div>
  </>
}

export function SupplierEditor(props: Props) {
  // Keep the revision that populated the form, even when another terminal saves before review.
  const [source] = useState(() => lookupProfile(props.records, props.name))
  if (!usePermission('reviewStock')) return <Modal title="Supplier profile" close={props.close}>
    <p className="workspace-error" role="alert">Only the owner or executive chef can manage suppliers.</p>
  </Modal>
  return <Edit props={props} source={source}/>
}
