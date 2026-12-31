import type { Authority } from '../shared/preorders'
import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react'
import { hasStaffPermission, type StaffPermission, type StaffSession } from '../shared/staff'
import type { Order } from './order'
import type { Preferences } from './settings/useSettings'
import { AccessForm, LocalSetup } from './auth/AccessForm'
import { StaffBar } from './auth/StaffBar'
import { useStaffSession, type SessionActions } from './auth/useStaffSession'
import './auth/access.css'

export const StaffContext = createContext<StaffSession & { preorders?: Authority | 'failed' }>({ required: true })
const SwitchGuard = createContext<(reason: string) => void>(() => {})
const WatchAccess = createContext<() => void | (() => void)>(() => {})

export function PrivateView() {
  const watch = useContext(WatchAccess)
  useLayoutEffect(watch, [watch])
  return null
}

export function useStaff() {
  return useContext(StaffContext)
}

export function usePermission(permission: StaffPermission) {
  const { user } = useStaff()
  return !!user && hasStaffPermission(user.role, permission)
}

export function useDuty(duty: 'materialReceipt' | 'dispatch' | 'productReceipt') {
  const { scope } = useStaff()
  const permission = duty === 'materialReceipt' ? 'production' : duty === 'productReceipt' ? 'receive' : 'dispatch'
  const allowed = usePermission(permission)
  return allowed && (!scope || (!scope.blocked && scope[duty]))
}

function switchBlock(order: Order, prefs: Preferences, books: boolean) {
  if (books) return 'Save or discard your Books changes before switching accounts.'
  if (order.stockBusy || order.sandbox?.shown || order.payment !== 'editing') return 'Finish the current transaction before switching accounts.'
  if (order.count) return 'Hold, finish or clear the current order before switching accounts.'
  if (prefs.busy || prefs.dirty || prefs.privateDirty) return 'Save or discard your settings changes before switching accounts.'
  return ''
}

export function useSwitchGuard(order: Order, prefs: Preferences, books: boolean) {
  const guard = useContext(SwitchGuard)
  const reason = switchBlock(order, prefs, books)
  useLayoutEffect(() => {
    guard(reason)
    return () => guard('')
  }, [guard, reason])
}

type WorkspaceProps = SessionActions & { session: StaffSession; children: ReactNode; locked: boolean }

function Workspace({ session, children, ...actions }: WorkspaceProps) {
  const [blocked, guard] = useState('')
  return <StaffContext.Provider value={session}>
    {session.user && <StaffBar user={session.user} blocked={blocked} {...actions}/>}
    <SwitchGuard.Provider value={guard}>{children}</SwitchGuard.Provider>
  </StaffContext.Provider>
}

export function StaffGate({ children }: { children: ReactNode }) {
  const { session, failed, watch, ...actions } = useStaffSession()
  if (failed && !session?.user) return <main className="staff-card">
    <p role="alert">Could not check staff access.</p>
    <button className="secondary" onClick={() => void actions.refresh(true)}>Try again</button>
  </main>
  if (!session) return <p className="m-auto" role="status">Checking staff access…</p>
  if (session.setupLocalOnly) return <LocalSetup refresh={actions.refresh}/>
  if (!session.required || !session.user) {
    return <AccessForm key={String(session.setupRequired)} setup={!!session.setupRequired} {...actions}/>
  }
  const key = [session.context, session.user.username, session.user.role].join(':')
  return <WatchAccess.Provider value={watch}>
    <Workspace key={key} session={session} locked={failed} {...actions}>{children}</Workspace>
  </WatchAccess.Provider>
}
