import { expect, test, vi } from 'vitest'
import type { Outlook } from '../../../shared/planning/forecast'
import { alertPrompt } from '../../../shared/planning/prompt'
import type { MaterialBook } from '../../api'
import type { Location } from '../useMaterialLocation'
import { deliveryGroups, draftIndent, due, routeAlert } from './routeAlert'

const today = '2026-10-01'
function row(code: string, receiveBy?: string, quantity = 40, urgent = true) {
  return { code, plan: { urgent, receiveBy, quantity, split: quantity > 100_000_000 } } as Outlook
}

function fixture() {
  const notify = vi.fn()
  const purchasing = vi.fn()
  return { notify, purchasing, nav: { notify, purchasing, alerts: vi.fn() } as unknown as Location }
}

test('separate delivery days protect short-lived items, and skip covered, oversized or future needs', () => {
  const now = row('A')
  const later = row('B', '2026-10-02')
  const rows = due([now, later, row('C', today, 0), row('D', today, 100_000_001), row('E', today, 20, false)])
  expect(rows).toEqual([now, later])
  const groups = deliveryGroups(rows, today)
  expect(groups.get(today)).toEqual([now])
  const { nav, purchasing, notify } = fixture()
  draftIndent(rows, today, nav)
  expect(notify).toHaveBeenCalledWith(expect.stringContaining('different delivery dates'))
  expect(purchasing).not.toHaveBeenCalled()
  draftIndent(groups.get('2026-10-02')!, today, nav)
  expect(purchasing).toHaveBeenCalledWith({
    request: { action: 'indent', neededBy: '2026-10-02', lines: [{ code: 'B', quantity: 40 }], notes: expect.any(String) },
  })
})

test('never open a blank or silently truncated purchase draft', () => {
  const { nav, purchasing, notify } = fixture()
  draftIndent([], today, nav)
  draftIndent(Array.from({ length: 101 }, (_, i) => row(String(i))), today, nav)
  expect(notify).toHaveBeenCalledTimes(2)
  expect(purchasing).not.toHaveBeenCalled()
})

test('a delivery date drafts only matching due lines and never falls back to a different day', () => {
  const { nav, purchasing, notify } = fixture()
  const book = { forecast: { today, rows: [row('A'), row('B', '2026-10-02')] } } as MaterialBook
  routeAlert(alertPrompt('Create indent from forecast for 2026-10-02')!, book, nav)
  expect(purchasing).toHaveBeenCalledWith({
    request: { action: 'indent', neededBy: '2026-10-02', lines: [{ code: 'B', quantity: 40 }], notes: expect.any(String) },
  })
  routeAlert(alertPrompt('Create indent from forecast for 2026-10-03')!, book, nav)
  expect(notify).toHaveBeenCalledWith(expect.stringContaining('delivery date'))
  expect(purchasing).toHaveBeenCalledTimes(1)
})
