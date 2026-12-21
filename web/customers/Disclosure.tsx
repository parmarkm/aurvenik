import { useLayoutEffect, useRef, useState } from 'react'
import { privacyNotice, type Customer, type CustomerOrder } from '../../shared/customers'
import { Editor } from './Editor'
import { HistoryList } from './Summary'
import { selection, type Change, type CustomerSummary } from './types'
import { useAction } from './useAction'

type Page = 'edit' | 'history'
type Props = Change & { customer: CustomerSummary; page: Page; find: (phone: string) => void }

const labels = {
  edit: 'Review profile details', history: 'Show order history',
}

function Consent(props: Props & { accept: (result: Customer | CustomerOrder[]) => void }) {
  const { customer, page, busy, back, find, accept } = props
  const [allowed, allow] = useState(false)
  const { run, error, conflict } = useAction<Customer | CustomerOrder[]>(props, false)
  const history = page === 'history'
  function disclose() {
    const { id, revision } = customer
    const approval = { id, revision, consent: true, ...privacyNotice }
    if (allowed) run(history ? '/api/customers/history' : '/api/customers/details', approval, accept)
  }
  return <>
    <div><h3>{labels[page]}</h3><p>{selection(customer).display}</p></div>
    <p>Confirm identity privately before showing information. A matching phone alone is insufficient.</p>
    {!conflict && <label className="customer-option">
      <input data-start type="checkbox" checked={allowed} disabled={busy} onChange={e => allow(e.target.checked)}/>
      {history ? 'Permission to show order history' : 'Permission to review profile details'}
    </label>}
    {error && <p role="alert" className="workspace-error">{error}</p>}
    {conflict ? <button className="primary" onClick={() => find('')}>Find customer again</button>
      : <button className="primary" disabled={busy || !allowed} onClick={disclose}>{labels[page]}</button>}
    {!conflict && <button className="customer-text" disabled={busy} onClick={back}>Back to customer</button>}
  </>
}

export function Disclosure(props: Props) {
  const [result, set] = useState<Customer | CustomerOrder[]>()
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!root.current) return
    const first = root.current.querySelector<HTMLElement>('[data-start]') ?? root.current
    first.focus({ preventScroll: true })
    root.current.closest('.modal')?.scrollTo({ top: 0 })
  }, [result])
  if (!result) return <Consent {...props} accept={set}/>
  return <div className="workspace-stack" tabIndex={-1} ref={root}>
    {Array.isArray(result) ? <>
      <button className="customer-text" onClick={props.back}>Back to customer</button>
      <HistoryList customer={props.customer} orders={result}/>
    </> : <Editor {...props} phone="" customer={result} permissions={false}/>}
  </div>
}
