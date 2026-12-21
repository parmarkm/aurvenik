import { useLayoutEffect, useRef, useState } from 'react'
import { Link2 } from 'lucide-react'
import type { Customer, CustomerView } from '../../shared/customers'
import { Modal } from '../Modal'
import { Lookup } from './Lookup'
import { HistoryList, Summary } from './Summary'
import { Editor } from './Editor'
import { Verify } from './Verify'
import { Availability } from './Availability'
import { selection, type Page, type PanelProps } from './types'
import './customers.css'

function usePanel(props: PanelProps) {
  const [action, setAction] = useState<Page>(props.intent?.action ?? 'find')
  const [page, go] = useState<Page>(action === 'create' || action === 'unlink' ? action : 'find')
  const [view, show] = useState<CustomerView>({ customer: null, orders: [] })
  const [phone, setPhone] = useState(props.intent?.phone ?? '')
  const [busy, setBusy] = useState(false)
  const start = (page: 'find' | 'create') => (value: string) => {
    setAction('find')
    setPhone(value)
    show({ customer: null, orders: [] })
    go(page)
  }
  function open(result: CustomerView) {
    show(result)
    go(['edit', 'history', 'permissions', 'verify'].includes(action) ? action : 'link')
  }
  function saved(customer: Customer) {
    if (props.selected?.id === customer.id) props.clearSelection()
    show({ customer, orders: view.orders })
    go('link')
  }
  const back = () => go(view.customer ? 'link' : 'find')
  return { action, page, go, view, phone, busy, setBusy, add: start('create'), find: start('find'), open, saved, back }
}

type Panel = ReturnType<typeof usePanel>

function Pages({ panel, props }: { panel: Panel; props: PanelProps }) {
  const { view: { customer, orders }, page, go } = panel
  if (page === 'unlink') return <p>Continue without a customer on this order?</p>
  if (page === 'find' && panel.action === 'verify') return <Availability><Lookup {...panel}/></Availability>
  if (page === 'find') return <Lookup {...panel}/>
  if (page === 'create' || page === 'edit' || page === 'permissions') {
    return <Editor {...panel} customer={customer} permissions={page === 'permissions'}/>
  }
  if (!customer) return null
  if (page === 'verify') return <Availability key={page} back={panel.back}>
    <Verify {...panel} customer={customer}/>
  </Availability>
  if (page === 'history') return <>
    <button className="customer-text" onClick={panel.back}>Back to customer</button>
    <HistoryList customer={customer} orders={orders}/>
  </>
  return <>
    <Summary customer={customer} go={go}/>
    {props.canLink
      ? <button className="primary" onClick={() => props.select(selection(customer))}><Link2 size={18}/>Link to order</button>
      : <p>Add items to an active order to link a customer.</p>}
    <button className="customer-text" onClick={() => panel.find('')}>Find another customer</button>
  </>
}

export default function CustomersModal(props: PanelProps) {
  const panel = usePanel(props)
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const target = root.current?.querySelector<HTMLElement>('[data-start]') ?? root.current
    target?.focus({ preventScroll: true })
    root.current?.closest('.modal')?.scrollTo({ top: 0 })
  }, [panel.page])
  return <Modal title="Customer" close={panel.busy ? undefined : props.close}>
    <div ref={root} tabIndex={-1} className="customer-panel workspace-stack" aria-busy={panel.busy}>
      {props.selected && <p className="workspace-status">Linked to this order · {props.selected.display}</p>}
      <Pages panel={panel} props={props}/>
      <button className="customer-walk" disabled={panel.busy} onClick={() => props.select()}>
        Continue as walk-in
      </button>
    </div>
  </Modal>
}
