import { expect, test } from 'vitest'
import { defaultSettings } from '../../../shared/settings'
import { registrations } from './organization'
import { payables, settlements } from './production'
import { project } from './project'

test('registrations describe recorded periods without identifiers, actors or claims of current validity', () => {
  const result = registrations([{
    id: 'hidden', actor: 'hidden', siteId: 'hidden', createdAt: 'hidden', gstin: 'hidden',
    status: 'registered', from: '2025-04-01', through: '2026-03-31',
  }])
  expect(result.rows).toEqual(['2025-04-01 to 2026-03-31 · registered'])
  expect(JSON.stringify(result)).not.toContain('hidden')
})

test('settlements reduce dues or leave supplier credit on the same bill', () => {
  const common = { supplier: 'Local', invoiceNumber: 'A', receivedAt: '', receivedBy: '', invoiceDate: '', lines: [] }
  const settlement = { supplier: 'Local', invoiceNumber: 'A', actor: '', at: '', date: '', reference: '', billId: 'a' }
  const { summary } = payables({
    bills: [
      { ...common, operationId: 'a', subtotal: 10000, tax: 500, total: 10500 },
      { ...common, operationId: 'b', invoiceNumber: 'B', subtotal: 20000, tax: 0, total: 20000 },
    ],
    settlements: [
      { ...settlement, operationId: 'first', action: 'payment', amount: 10000 },
      { ...settlement, operationId: 'second', action: 'credit', amount: 1000, reason: 'Agreed adjustment' },
    ],
  })
  expect(summary).toBe('₹200 due · ₹5 supplier credit')
})

test('a swappable ledger keeps its method receiver when the assistant reads it', async () => {
  const books = {
    revision: 8,
    async books() { return { company: null, entries: [], revision: this.revision } },
  }
  const report = await project('books', {
    books, today: async () => { throw new Error('not required') },
  }, {
    role: 'admin', currentAI: async () => defaultSettings.ai,
    staff: { read: async () => ({ accounts: [], revision: 1 }) },
  })
  expect(report.source).toContain('revision 8')
})

test('AP-06 local settlement summaries distinguish a supplier debit note from a credit', () => {
  const bill = { supplier: 'Test', invoiceNumber: 'A', receivedAt: '', receivedBy: '', invoiceDate: '', lines: [] }
  const debit = {
    supplier: 'Test', invoiceNumber: 'A', actor: '', at: '', date: '', reference: '', billId: 'a',
    operationId: 'adjust', action: 'credit' as const, debit: true as const, amount: 500, reason: 'Price adjustment',
  }
  expect(settlements([debit]).rows[0]).toContain('debit · ₹5')
  const report = payables({
    bills: [{ ...bill, operationId: 'a', subtotal: 10000, tax: 500, total: 10500 }], settlements: [debit],
  })
  expect(report.rows[0]).toContain('₹5 debited')
  expect(report.summary).toContain('₹110 due')
})
