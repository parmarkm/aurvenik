import { expect, test } from 'vitest'
import { documentTotals, lineAmounts } from '../../modules/tax'
import type { BookChange, Books } from '../books'
import { trialBalance } from '../books/trial'
import { hasBillingJournal, journal, labels, missingAccounts, retailRefundJournal, suggestedCodes as codes } from './index'

const date = '2026-04-01'
const period = { kind: 'period', start: date, end: '2026-04-30' } as const
const company = { id: 'a', legalName: 'Demo Ltd', companyType: 'private-limited', createdAt: date } as const

function book(...changes: BookChange[]): Books {
  const entries = changes.map((change, i) => ({
    id: String(i), companyId: company.id, revision: i + 1, actor: 'owner', at: date, change,
  }))
  return { company, revision: entries.length, entries }
}

const chart = missingAccounts(book(), codes)
const ledger = book(period, ...chart)
const local = {
  amount: 12000, discount: 0, inclusive: true, reverse: false, gstBps: 500, cessBps: 0, levy: 'sgst',
} as const
const totals = documentTotals([lineAmounts(local)], false)
const cash = { date, number: 'INV-1', kind: 'invoice', settlement: 'cash', totals } as const

test('SAL-01 propose only missing roles and validate company, uniqueness and category before approval', () => {
  const asset = { kind: 'account', code: '101', category: 'asset', name: 'Drawer' } as const
  const mapping = { ...codes, cash: asset.code }
  expect(missingAccounts(book(asset), mapping)).toEqual(chart.filter(a => a.code !== codes.cash))
  expect(missingAccounts(ledger, codes)).toEqual([])
  expect(() => missingAccounts(book(asset), { ...mapping, revenue: '101' })).toThrow(/distinct/)
  expect(() => missingAccounts(book(asset), { ...codes, revenue: '101' })).toThrow(/income/)
  expect(() => missingAccounts(book({ ...asset, name: labels.cash }), codes)).toThrow(/distinct/)
  expect(() => missingAccounts({ ...ledger, company: null }, codes)).toThrow(/company/)
  expect(() => missingAccounts({ ...ledger, company: { ...company, id: 'b' } }, codes)).toThrow(/company/)
  expect(() => journal(book(period), codes, cash)).toThrow(/accounts/)
})

test('SAL-04 ₹120 inclusive cash, local odd paisa, union territory and explicit exempt supply', () => {
  const localSale = journal(ledger, codes, cash)
  expect(localSale).toEqual(journal(ledger, codes, cash))
  expect(localSale.lines).toEqual([
    { code: codes.cash, side: 'debit', paise: 12000 },
    { code: codes.revenue, side: 'credit', paise: 11429 },
    { code: codes.cgst, side: 'credit', paise: 286 },
    { code: codes.sgst, side: 'credit', paise: 285 },
  ])
  const ut = lineAmounts({ ...local, levy: 'utgst' })
  expect(journal(ledger, codes, { ...cash, totals: documentTotals([ut], false) }).lines.at(-1))
    .toEqual({ code: codes.utgst, side: 'credit', paise: 285 })
  const exempt = documentTotals([lineAmounts({ ...local, gstBps: 0 })], false)
  expect(journal(ledger, codes, { ...cash, kind: 'supply', totals: exempt }).lines).toHaveLength(2)
})

test('SAL-06/09 credit, debit and cash corrections reconcile sales, output tax, receivables and refund liability', () => {
  const interstate = { ...local, amount: 10000, discount: 1000, inclusive: false, levy: 'igst', cessBps: 100 } as const
  const adjustment = { ...interstate, amount: 1000, discount: 0 }
  const order = { ...cash, number: 'INV-2', settlement: 'credit', totals: documentTotals([lineAmounts(interstate)], false) } as const
  const changed = { ...order, totals: documentTotals([lineAmounts(adjustment)], false) }
  const entries = [
    journal(ledger, codes, order),
    journal(ledger, codes, { ...changed, number: 'CN-1', kind: 'credit' }),
    journal(ledger, codes, { ...changed, number: 'DN-1', kind: 'debit' }),
    journal(ledger, codes, cash),
    journal(ledger, codes, { ...cash, number: 'CN-2', kind: 'credit' }),
  ]
  const result = trialBalance(book(period, ...chart, ...entries), date)!
  const balance = (code: string) => result.rows.find(row => row.code === code)?.end
  expect(result.balanced).toBe(true)
  expect(balance(codes.receivable)).toBe(9540n)
  expect(balance(codes.cash)).toBe(12000n)
  expect(balance(codes.refunds)).toBe(-12000n)
  expect(balance(codes.revenue)).toBe(-9000n)
  expect(balance(codes.igst)).toBe(-450n)
  expect(balance(codes.cess)).toBe(-90n)
  expect(balance(codes.cgst)).toBe(0n)
  expect(balance(codes.sgst)).toBe(0n)
})

test('SAL-04/09 reject unsupported cash debit, tax on exempt, unsafe, imbalanced and locked postings', () => {
  const locked = book(period, ...chart, { kind: 'lock', start: date, reason: 'Close' })
  const tryTotals = (changes: Partial<typeof totals>) =>
    () => journal(ledger, codes, { ...cash, totals: { ...totals, ...changes } })
  expect(() => journal(ledger, codes, { ...cash, kind: 'debit' })).toThrow(/credit/)
  expect(() => journal(ledger, codes, { ...cash, kind: 'supply' })).toThrow(/tax/)
  expect(tryTotals({ recipient: 1 })).toThrow(/reverse/)
  expect(tryTotals({ rounding: 1 })).toThrow(/rounding/)
  expect(tryTotals({ base: 1.5 })).toThrow(/paise/)
  expect(tryTotals({ base: Number.MAX_SAFE_INTEGER + 1 })).toThrow(/paise/)
  expect(tryTotals({ base: 1 })).toThrow(/balance/)
  expect(() => journal(ledger, codes, { ...cash, date: '2026-05-02' })).toThrow(/open accounting period/)
  expect(() => journal(locked, codes, cash)).toThrow(/locked/)
})

test('OB-03G · the linked journal must belong to Billing with matching date, amounts and origin', () => {
  const entry = journal(ledger, codes, cash)
  const posted = { ...entry, source: 'billing' }
  const evidence = book(period, ...chart, posted, { kind: 'lock', start: date, reason: 'Close' })
  const { id, revision } = evidence.entries.at(-2)!
  expect(hasBillingJournal(evidence, codes, cash, id, revision)).toBe(true)
  expect(hasBillingJournal(evidence, codes, cash, id, revision + 1)).toBe(false)
  expect(hasBillingJournal(evidence, codes, cash, 'another', revision)).toBe(false)
  expect(hasBillingJournal(evidence, codes, { ...cash, date: '2026-04-02' }, id, revision)).toBe(false)
  expect(hasBillingJournal(book(period, ...chart, entry), codes, cash, id, revision)).toBe(false)
  posted.lines[0].paise -= 1
  expect(hasBillingJournal(evidence, codes, cash, id, revision)).toBe(false)
})

test('OB-03G · refund debits only the outstanding liability and credits original tender methods', () => {
  const mapping = { ...codes, upi: 'AR.UPI', card: 'AR.CARD' }
  const books = book(period, ...missingAccounts(book(), mapping))
  const payment = { total: 12000, tender: { cash: 2000, upi: 3000, card: 7000 } }
  expect(retailRefundJournal(books, mapping, date, 42, payment).lines).toEqual([
    { code: codes.refunds, side: 'debit', paise: 12000 },
    { code: codes.cash, side: 'credit', paise: 2000 },
    { code: mapping.upi, side: 'credit', paise: 3000 },
    { code: mapping.card, side: 'credit', paise: 7000 },
  ])
  expect(() => retailRefundJournal(ledger, codes, date, 42, payment)).toThrow(/UPI clearing/)
  expect(() => retailRefundJournal(books, mapping, date, 42, { ...payment, total: 12001 })).toThrow(/payment amounts/)
  expect(() => retailRefundJournal(books, mapping, '2026-05-01', 42, payment)).toThrow(/open accounting period/)
})
