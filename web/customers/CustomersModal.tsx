import { useLayoutEffect, useRef, useState } from 'react'
import { Modal } from '../Modal'
import { Lookup } from './Lookup'
import { LinkOrder, Summary } from './Summary'
import { Editor } from './Editor'
import { Verify } from './Verify'
import { Availability } from './Availability'
import { Erase } from './Erase'
import { Permissions } from './Permissions'
import { Disclosure } from './Disclosure'
import { Privacy, ReadNotice } from './Privacy'
import type { CustomerSummary, PrivatePage as Page, PanelProps } from './types'
import './customers.css'

function usePage(props: PanelProps) {
  const [action, setAction] = useState<Page>(props.erase && props.owner ? 'erase' : props.intent?.action ?? 'find')
  const [page, go] = useState<Page>(action === 'create' || action === 'unlink' ? action : 'find')
  const [allowed, allow] = useState(false)
  return { action, setAction, page, go, allowed, allow }
}

function usePanel(props: PanelProps) {
  const { action, setAction, page, go, allowed, allow } = usePage(props)
  const [customer, show] = useState<CustomerSummary | null>(null)
  const [phone, setPhone] = useState(props.intent?.phone ?? '')
  const [busy, setBusy] = useState(false)
  const start = (page: 'find' | 'create') => (value: string) => {
    setAction('find')
    setPhone(value)
    show(null)
    if (page === 'find' && !value) allow(false)
    go(page)
  }
  function open(result: { customer: CustomerSummary | null }) {
    show(result.customer)
    go(['edit', 'history', 'permissions', 'verify', 'erase'].includes(action) ? action : 'link')
  }
  function saved(value: CustomerSummary) {
    if (props.selected?.id === value.id) props.clearSelection()
    show(value)
    go('link')
  }
  const back = () => go(customer ? 'link' : 'find')
  return { action, page, go, customer, phone, busy, setBusy, add: start('create'), find: start('find'), open, saved, back, allowed, allow }
}

type Panel = ReturnType<typeof usePanel>

function PrivatePages({ panel, props }: { panel: Panel; props: PanelProps }) {
  const { customer, page, go } = panel
  if (!panel.allowed) return <Privacy admit={() => panel.allow(true)}/>
  if (page === 'find') return <Lookup {...panel}/>
  if (page === 'create') return <Editor {...panel} customer={null} permissions={false}/>
  if (!customer) return null
  if (page === 'erase' && props.owner) return <Erase {...panel} customer={customer}
    clearSelection={() => { if (props.selected?.id === customer.id) props.clearSelection() }} done={props.close}/>
  if (page === 'verify') return <Availability key={page} back={panel.back}>
    <Verify {...panel} customer={customer}/>
  </Availability>
  if (page === 'permissions') return <Permissions {...panel} customer={customer}/>
  if (page === 'edit' || page === 'history') {
    return <Disclosure {...panel} customer={customer} page={page}/>
  }
  return <>
    <Summary customer={customer} go={go}/>
    {props.canLink ? <LinkOrder customer={customer} select={props.select}/>
      : <p>{props.member ? 'Member orders cannot be linked to a separate customer.' : 'Add items to an active order to link a customer.'}</p>}
    {props.owner && <button className="customer-text" onClick={() => go('erase')}>Review erasure</button>}
    <button className="customer-text" onClick={() => panel.find('')}>Find another customer</button>
  </>
}

function Pages({ panel, props }: { panel: Panel; props: PanelProps }) {
  if (panel.page === 'unlink') return <p>Continue without a customer on this order?</p>
  const content = <PrivatePages panel={panel} props={props}/>
  if (panel.page === 'find' && panel.action === 'verify') return <Availability>{content}</Availability>
  return content
}

function useErasure(panel: Panel, props: PanelProps) {
  const [removed, report] = useState(false)
  useLayoutEffect(() => {
    if (!panel.customer || panel.page === 'erase' || !window.BroadcastChannel) return
    let channel: BroadcastChannel
    try { channel = new BroadcastChannel('aurvenik-customer-events') } catch { return }
    channel.onmessage = event => {
      if (event.data?.erased !== panel.customer?.id) return
      if (props.selected?.id === panel.customer?.id) props.clearSelection()
      panel.find('')
      report(true)
    }
    return () => channel.close()
  }, [panel, props])
  return removed && !panel.allowed
}

export default function CustomersModal(props: PanelProps) {
  const panel = usePanel(props)
  const removed = useErasure(panel, props)
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const target = root.current?.querySelector<HTMLElement>('[data-start]') ?? root.current
    target?.focus({ preventScroll: true })
    root.current?.closest('.modal')?.scrollTo({ top: 0 })
  }, [panel.page, panel.allowed])
  return <Modal title="Customer" close={panel.busy ? undefined : props.close}>
    <div ref={root} tabIndex={-1} className="customer-panel workspace-stack" aria-busy={panel.busy}>
      {props.selected && <p className="workspace-status">Linked to this order · {props.selected.display}</p>}
      {removed && <p className="workspace-error" role="alert">This profile was erased. Start a new lookup with permission.</p>}
      <Pages panel={panel} props={props}/>
      {panel.allowed && <ReadNotice/>}
      <button className="customer-walk" disabled={panel.busy} onClick={() => props.select()}>
        Continue as walk-in
      </button>
    </div>
  </Modal>
}
