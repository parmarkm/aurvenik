import { expect, test } from 'vitest'
import type { BookChange, Books } from '../books'
import { trialBalance } from '../books/trial'
import { journal, labels, missingAccounts, suggestedCodes as codes } from './index'

const date = '2026-04-01'
const company = { id: 'A', legalName: 'Practice', companyType: 'private-limited', createdAt: date } as const
const period = { kind: 'period', start: date, end: '2026-04-30' } as const

function book(...changes: BookChange[]): Books {
  const entries = changes.map((change, i) => ({
    id: String(i), companyId: company.id, revision: i + 1, actor: 'owner', at: date, change,
  }))
  return { company, revision: entries.length, entries }
}

const chart = missingAccounts(book(), codes)
const ledger = book(period, ...chart)

test('AP-01 explicitly map existing codes and preview only missing accounts without modifying Books', () => {
  const bank = { kind: 'account', code: '101', category: 'asset', name: 'Bank' } as const
  const partial = book(bank)
  const request = { ...codes, bank: bank.code }
  expect(missingAccounts(partial, request)).toEqual(chart.filter(account => account.code !== codes.bank))
  expect(missingAccounts(ledger, codes)).toEqual([])
  expect(partial.entries).toHaveLength(1)
  expect(() => missingAccounts(book({ ...bank, category: 'expense' }), request)).toThrow(/asset/)
  expect(() => missingAccounts(book({ ...bank, name: labels.payable }), codes)).toThrow(/exists/)
  expect(() => missingAccounts(book(), { ...codes, bank: ' ap.stock ' })).toThrow(/distinct/)
  expect(() => missingAccounts({ ...partial, company: null }, request)).toThrow(/company/)
  expect(() => missingAccounts({ ...partial, company: { ...company, id: 'B' } }, request)).toThrow(/company/)
})

test('AP-02 net the provisional receipt only once and reconcile the difference in the same posting', () => {
  const invoice = [
    { unbilled: 60_000, inventory: -60_000 },
    { inventory: 65_000, pending: 6_500, payable: -71_500 },
  ]
  const posted = journal(ledger, codes, date, 'Receipt allocation', invoice)!
  expect(posted).toEqual(journal(ledger, codes, date, 'Receipt allocation', [...invoice].reverse()))
  expect(posted.lines).toEqual([
    { code: codes.payable, side: 'credit', paise: 71_500 },
    { code: codes.inventory, side: 'debit', paise: 5_000 },
    { code: codes.unbilled, side: 'debit', paise: 60_000 },
    { code: codes.pending, side: 'debit', paise: 6_500 },
  ])
})

test.each([18_000, 10_800, 0])('AP-08 retain the full supplier balance with %i paise eligible', eligible => {
  const bill = journal(ledger, codes, date, 'Purchase', [{ inventory: 100_000, pending: 18_000, payable: -118_000 }])!
  const review = journal(ledger, codes, date, 'Review', [{ pending: -18_000, eligible, inventory: 18_000 - eligible }])!
  const result = trialBalance(book(period, ...chart, bill, review), date)!
  const balance = (code: string) => result.rows.find(row => row.code === code)?.end
  expect(result.balanced).toBe(true)
  expect(balance(codes.pending)).toBe(0n)
  expect(balance(codes.eligible)).toBe(BigInt(eligible))
  expect(balance(codes.inventory)).toBe(BigInt(118_000 - eligible))
  expect(balance(codes.payable)).toBe(-118_000n)
})

test('AP-11 reject closed and missing periods even for zero balance changes', () => {
  const locked = book(period, ...chart, { kind: 'lock', start: date, reason: 'Complete' })
  const empty = [{ pending: 1 }, { pending: -1 }]
  expect(journal(ledger, codes, date, 'Matching only', empty)).toBeUndefined()
  expect(() => journal(locked, codes, date, 'Match', empty)).toThrow(/locked/)
  expect(() => journal(ledger, codes, '2026-05-01', 'Match', empty)).toThrow(/open accounting period/)
  expect(() => journal(ledger, codes, '2026-04-31', 'Match', empty)).toThrow(/calendar/)
  expect(() => journal(book(period), codes, date, 'Match', empty)).toThrow(/accounts/)
})

test('AP-11 never round, balance automatically or accept unsafe paise', () => {
  const max = Number.MAX_SAFE_INTEGER
  expect(() => journal(ledger, codes, date, 'Test', [{ bank: 0.2 }])).toThrow(/integer/)
  expect(() => journal(ledger, codes, date, 'Test', [{ bank: 25, payable: -26 }])).toThrow(/balance/)
  expect(() => journal(ledger, codes, date, 'Test', [{ bank: max }, { bank: 1 }])).toThrow(/too large/)
  expect(() => journal(ledger, codes, date, 'Test', [{ bank: max, inventory: 1, payable: -max }])).toThrow(/too large/)
})
