import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { renderAsOwner } from '../../tests/render-as-owner'
import { afterEach, expect, test, vi } from 'vitest'
import type { BatchPlan } from '../../shared/batches'
import type { StaffSession } from '../../shared/staff'
import type { WasteRecord } from '../../shared/waste'
import { StaffContext } from '../StaffGate'
import type { TicketTarget } from './Ticket'
import { Transfers } from './Transfers'
import { WasteDetails } from './WasteDetails'
import { transferIssue } from './transferReview'

const today = '2026-12-16'
const expiry = '2026-12-15'
const manufactured = '2026-12-14'
const plan: BatchPlan = {
  number: 1, operationId: 'batch', productId: 'bread', name: 'Bread', ingredients: [],
  menuRevision: 0, recipeRevision: 1, quantity: 10, days: 1, manufactured, expiry,
  output: { quantity: 10, manufactured, expiry },
  dispatches: [{ operationId: 'send', quantity: 7, dispatchedAt: manufactured }],
}
const record: WasteRecord = {
  operationId: 'c32258e3-09b3-4a65-bb32-490d685f67f1', location: 'bakery', expiredTransfer: true,
  dispatchLinks: [{ dispatchId: 'send', quantity: 7 }], quantity: 7, reason: 'Expired in transit',
  reportedAt: today, reportedBy: 'chef', status: 'rejected',
}
const returned = { ...plan, waste: [record] }
const target: TicketTarget = { number: 1, expiredTransfer: 3, location: 'bakery', section: 'Transfers' }
const saved = () => { throw new Error('A preview cannot write to the store.') }

function transfers(batch: BatchPlan, date = today) {
  return renderAsOwner(createElement(Transfers, { plan: batch, target, today: date, saved }))
}

afterEach(() => vi.unstubAllGlobals())

function linked(role: 'chef' | 'cashier', assigned: boolean) {
  const value: StaffSession = {
    required: true, user: { username: 'team', role },
    scope: { blocked: false, materialReceipt: false, dispatch: assigned, productReceipt: assigned, review: [] },
  }
  return renderToStaticMarkup(createElement(StaffContext.Provider, { value },
    createElement(Transfers, { plan, target: { number: 1 }, today, saved }),
    createElement(WasteDetails, { plan, target: { number: 1, waste: 1 }, refresh: saved })))
}

test.each(['chef', 'cashier'] as const)('EMP-005 expired movement requires a duty but ordinary waste remains available to %s', role => {
  const denied = linked(role, false)
  expect(denied).toContain('Expired in transit')
  expect(denied).not.toContain('Confirm expired transfer')
  expect(denied).toContain('Submit waste for review')
  const assigned = linked(role, true)
  expect(assigned).toContain('Confirm expired transfer')
  expect(assigned).toContain(role === 'chef' ? 'Returned to bakery' : 'Arrived at outlet')
  expect(assigned).not.toContain(role === 'chef' ? 'Arrived at outlet' : 'Returned to bakery')
})

test('EMP-005 a changed role cannot retry a transfer for the former destination', () => {
  const input = { operationId: record.operationId, quantity: 7, reason: record.reason, photo: 'abc', expiredTransfer: true }
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => key === 'aurvenik.expired-transfer.v1.1'
    ? JSON.stringify({ location: 'bakery', input }) : null })
  const html = linked('cashier', true)
  expect(html).toContain('requires access to the bakery')
  expect(html).not.toContain('Retry expired transfer')
})

test('on expiry day ordinary receipt still applies, then only expired transfer evidence is allowed', () => {
  expect(transferIssue(plan, expiry, target)).toContain('refresh Batches')
  expect(transfers(plan, expiry)).toContain('Confirm outlet receipt')
  expect(transfers(plan, expiry)).not.toContain('Confirm expired transfer')
  expect(transferIssue(plan, today, target)).toBeUndefined()
  const html = transfers(plan)
  expect(html).toContain('Returned to bakery')
  expect(html).toContain('value="bakery" selected')
  expect(html).toContain('max="7" value="3"')
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Confirm expired transfer/)
  expect(html).not.toMatch(/Confirm (dispatch|outlet receipt)/)
})

test.each([{ dispatching: 1 }, { receiving: 1 }, { replenish: 1 }])('rejects normal movement %j after expiry', action => {
  expect(transferIssue(plan, today, { number: 1, ...action })).toContain('expired')
})

test('review checks remaining transit and uses actual expiry even when the plan was for another date', () => {
  expect(transferIssue({ ...plan, expiry: today }, today, target)).toBeUndefined()
  expect(transferIssue(plan, today, { ...target, expiredTransfer: 8 })).toContain('Only 7')
  expect(transferIssue(returned, today, target)).toContain('No expired units')
  expect(transfers(returned)).not.toContain('Expired quantity')
  expect(transfers(returned)).toContain('7 accounted for after expiry')
})

test('a rejected disposal still shows physical destination, dispatch and linked evidence', () => {
  const html = renderAsOwner(createElement(WasteDetails, { plan: returned, target: { number: 1 }, refresh: saved }))
  expect(html).toContain('Returned to bakery after expiry')
  expect(html).toContain('Dispatch #1 · 7 of 7')
  expect(html).toContain('/api/waste/photos/' + record.operationId)
  expect(html).toContain('Keep expired units off sale')
  expect(html).not.toContain('Approve waste')
})

test('the pending expired transfer remains recoverable at zero transit, separate from ordinary waste', () => {
  const input = { operationId: record.operationId, quantity: 7, reason: record.reason, photo: 'abc', expiredTransfer: true }
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => key === 'aurvenik.expired-transfer.v1.1'
    ? JSON.stringify({ location: 'bakery', input }) : null })
  expect(transfers(returned)).toContain('Retry expired transfer')
  expect(transfers(returned)).not.toContain('Confirm expired transfer')
  const html = renderAsOwner(createElement(WasteDetails, { plan: returned, target: { number: 1, waste: 2 }, refresh: saved }))
  expect(html).toContain('Submit waste for review')
  expect(html).not.toContain('Retry expired transfer')
})

test('a lost receipt from before expiry can still be retried, with no new receipt allowed', () => {
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => key === 'aurvenik.outlet-receipt.v1.1'
    ? JSON.stringify({ operationId: record.operationId, quantity: 2 }) : null })
  const html = transfers(plan)
  expect(html).toContain('Retry receipt')
  expect(html).not.toContain('Confirm expired transfer')
  expect(html).not.toContain('Confirm outlet receipt')
})
