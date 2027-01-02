import { createContext, Suspense, useContext, useId, useLayoutEffect, useState, type ReactNode } from 'react'
import { ChevronRight, UserRound } from 'lucide-react'
import type { Checkout } from '../shared/contracts'
import { privacyNotice } from '../shared/customers'
import { PrivateView, usePermission } from './StaffGate'
import { customerPrompt, erasurePrompt, type CustomerIntent } from '../shared/customerPrompt'
import { CustomersModal, type SelectedCustomer } from './customers'

type Link = { operationId: string; selected: SelectedCustomer }
type Panel = { intent?: CustomerIntent; erase?: boolean }
type Flow = {
  link?: Link
  choose: (link?: Link) => void
  panel?: Panel
  show: (panel?: Panel) => void
}
const CustomerContext = createContext<Flow | undefined>(undefined)

// StaffGate remounts the session on an account switch. Never cache a profile
// with an editable cart, its stock reservation or a held order.
export function CustomerSession({ children }: { children: ReactNode }) {
  const [link, choose] = useState<Link>()
  const [panel, show] = useState<Panel>()
  return <CustomerContext.Provider value={{ link, choose, panel, show }}>{children}</CustomerContext.Provider>
}

export function useCustomerRequest() {
  const flow = useContext(CustomerContext)
  const owner = usePermission('admin')
  return (text: string) => {
    if (owner && flow && erasurePrompt(text)) return () => flow.show({ erase: true })
    const intent = customerPrompt(text)
    if (intent && flow) return () => flow.show({ intent })
  }
}

function current(link: Link | undefined, operationId: string) {
  return link?.operationId === operationId ? link.selected : undefined
}

export function useCashCustomer(order: Checkout) {
  const flow = useContext(CustomerContext)
  const selected = order.items.length ? current(flow?.link, order.operationId) : undefined
  useLayoutEffect(() => {
    // Clear even when a held order later resumes under its original ID.
    if (flow?.link && !selected) flow.choose()
  }, [flow, selected])
  return { selected, forget: () => flow?.choose() }
}

export function cashPayload(order: Checkout, selected?: SelectedCustomer): Checkout {
  const payload = { ...order }
  delete payload.customer
  delete payload.linkConsent
  if (selected) {
    payload.customer = { id: selected.id, revision: selected.revision }
    payload.linkConsent = privacyNotice.notice
  }
  return payload
}

export function CustomerCaption({ operationId }: { operationId: string }) {
  const selected = current(useContext(CustomerContext)?.link, operationId)
  return selected ? <p>Customer · <b>{selected.display}</b></p> : null
}

type PickerProps = { operationId: string; count: number; disabled: boolean; member?: boolean }

export function CustomerPicker({ operationId, count, disabled, member }: PickerProps) {
  const flow = useContext(CustomerContext)
  const owner = usePermission('admin')
  const summary = useId()
  if (!flow) return null
  const selected = current(flow.link, operationId)
  const canLink = count > 0 && !disabled && !member
  const close = () => flow.show()
  const select = (customer?: SelectedCustomer) => {
    if (customer && !canLink) return
    flow.choose(customer && { operationId, selected: customer })
    close()
  }
  return <>
    <button className="cart-customer" aria-label="Customer" aria-describedby={summary} aria-haspopup="dialog"
      disabled={disabled} onClick={() => flow.show({})}>
      <UserRound size={17}/>Customer<span id={summary}>{selected?.display ?? (member ? 'Directory only' : 'Walk-in')}</span><ChevronRight size={16}/>
    </button>
    {flow.panel && !disabled && <Suspense fallback={<p role="status">Opening customer…</p>}>
      <PrivateView/>
      <CustomersModal key={operationId} owner={owner} erase={flow.panel.erase} intent={flow.panel.intent} selected={selected}
        member={member} canLink={canLink} select={select} clearSelection={() => flow.choose()} close={close}/>
    </Suspense>}
  </>
}
