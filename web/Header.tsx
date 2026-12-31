import { Notice } from './intelligence/Notice'
import * as Dialog from '@radix-ui/react-dialog'
import { useState } from 'react'
import {
  History, BookOpen, BookOpenCheck, ChartNoAxesCombined, ChefHat, ChevronRight, ClipboardCheck,
  LayoutDashboard, LayoutGrid, Package, Settings, Sparkles, Store, Users, Warehouse, X,
} from 'lucide-react'
import { version } from '../package.json'
import type { Section } from '../shared/settings'
import { hasStaffPermission, staffRoleLabels, type StaffRole } from '../shared/staff'
import { batchWorkspace } from './batches/workspace'
import { logoUrl } from './branding/logos'
import { PrivateView, usePermission, useStaff } from './StaffGate'
import './navigation.css'

const workspaces = [
  ['Dashboard', LayoutDashboard, 'Live production, stock and outlet activity'],
  ['Sales', ChartNoAxesCombined, 'Receipts and sales by product'],
  ['Night close', ClipboardCheck, 'Stock counts, cash and sign-off'],
  ['Batches', Package, ''],
  ['Inventory management', Warehouse, 'Materials, purchasing, suppliers and stock'],
  ['Recipes', ChefHat, 'Ingredients, yield and packaging'],
  ['Menu items', BookOpen, 'Prices, availability and barcodes'],
  ['Books', BookOpenCheck, 'Company accounts, entries and trial balance'],
  ['Activity log', History, 'Sales, stock and staff changes'],
  ['Staff', Users, 'Accounts, roles and permissions'],
  ['general', Settings, 'Business, branding, receipts and AI'],
] as const

export type Page = 'Point of sale' | typeof workspaces[number][0] | Section
type Navigation = { page: Page; go: (page: Page) => void }

export function isSettings(page: Page): page is Section {
  return page === 'general' || page === 'receipt' || page === 'branding' || page === 'ai'
}

// The prompt catalogue checks the role ceiling. Navigation must also check the active assignment.
export function staffPage(role: StaffRole | undefined, page: Page, session?: ReturnType<typeof useStaff>) {
  if (!role) return false
  if (hasStaffPermission(role, 'admin') || page === 'Batches' || page === 'Dashboard') return true
  if (page === 'Sales' && session?.preorders && session.preorders !== 'failed' && !hasStaffPermission(role, 'counter')) {
    return !session.scope?.blocked && session.preorders.actions.length > 0
  }
  if (page === 'Sales' && role === 'executive-chef') return !session?.scope?.blocked
  if (page === 'Recipes' || page === 'Inventory management') return hasStaffPermission(role, 'production')
  if (page === 'Night close' && hasStaffPermission(role, 'reviewStock')) return !session || (!session.scope?.blocked && !!session.scope?.review.length)
  if (page === 'Point of sale' || page === 'Sales' || page === 'Night close') return hasStaffPermission(role, 'counter')
  return false
}

function workspaceEntry(key: Page, session: ReturnType<typeof useStaff>) {
  const role = session.user?.role
  if (key === 'Sales' && role && session.preorders && !hasStaffPermission(role, 'counter')) {
    return { title: 'Pre-orders', description: 'Your assigned pickup and payment duties' }
  }
  if (key === 'Sales' && role === 'executive-chef') {
    return { title: 'Pre-order refunds', description: 'Review the return of advances' }
  }
  if (key === 'Batches') return batchWorkspace(role, session.scope)
  if (key === 'Night close' && role === 'executive-chef') {
    return { title: 'Stock shortages', description: 'Check counts and resolve stock on hold' }
  }
}

function WorkspaceList({ page, go }: Navigation) {
  const session = useStaff()
  const role = session.user?.role
  const canReview = usePermission('production')
  return <nav className="workspace-list" aria-label="Main">
    {staffPage(role, 'general', session) && <PrivateView/>}
    {workspaces.filter(([key]) => staffPage(role, key, session)).map(([key, Icon, description]) => {
      const entry = workspaceEntry(key, session)
      const name = entry?.title ?? (key === 'general' ? 'Settings' : key)
      const active = key === 'general' ? isSettings(page) : page === key
      return <button key={key} aria-label={name} aria-pressed={active} onClick={() => go(active ? page : key)}>
        <Icon size={21}/>
        <span>{name}<small>
          {key === 'Dashboard' && canReview ? <Notice fallback={description}/> : entry?.description ?? description}
        </small></span>
        <ChevronRight size={17}/>
      </button>
    })}
  </nav>
}

function WorkspaceMenu({ page, go, blocked }: Navigation & { blocked?: boolean }) {
  const [open, setOpen] = useState(false)
  const { user } = useStaff()
  function select(next: Page) {
    setOpen(false)
    if (next !== page) go(next)
  }
  return <Dialog.Root open={open} onOpenChange={next => {
    if (next) window.dispatchEvent(new Event('aurvenik:preorders'))
    setOpen(next)
  }}>
    <Dialog.Trigger className="workspace-trigger" disabled={blocked}><LayoutGrid/>Workspaces</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="shade workspace-shade"/>
      <Dialog.Content className="workspace-drawer" aria-describedby={undefined}>
        <div className="modal-head">
          <Dialog.Title>Workspaces</Dialog.Title>
          <Dialog.Close aria-label="Close workspaces"><X size={20}/></Dialog.Close>
        </div>
        <WorkspaceList page={page} go={select}/>
        <footer><span>{user && user.username + ' · ' + staffRoleLabels[user.role]}</span>Aurvenik v{version}</footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

function CounterBrand({ logo }: { logo: string }) {
  return <div className="brand">
    {logo === 'aurvenik' && <img src="/brand.svg" alt=""/>}
    {logo === 'aurvenik' || logo === 'none'
      ? <span>Aurvenik</span>
      : <img className="business-logo" src={logoUrl(logo)} alt="Primary logo"/>}
  </div>
}

type Props = Navigation & { blocked?: boolean; ask: () => void; logo: string; count: number }

export function Header({ page, go, ask, logo, count, blocked }: Props) {
  const role = useStaff().user?.role
  const selling = page === 'Point of sale'
  return <header className="app-header">
    <CounterBrand logo={logo}/>
    {staffPage(role, 'Point of sale') && <button className="pos-link" disabled={blocked} aria-pressed={selling}
      aria-label="Point of sale" onClick={() => go('Point of sale')}>
      <Store/><span className="pos-full">Point of sale</span><span className="pos-short">POS</span>
      {!selling && count > 0 && <span className="basket-count">{count}</span>}
    </button>}
    <div className="header-end">
      <button className="ask" disabled={blocked} onClick={ask}><Sparkles/> Ask AI</button>
      <WorkspaceMenu page={page} go={go} blocked={blocked}/>
    </div>
  </header>
}
