import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import type { Books } from '../shared/books'
import { trialBalance } from '../shared/books/trial'
import { seedBooks, seedChange, seedJournal } from '../tests/books-posting'
import { openStore } from './store'

const april = '2026-04-01'
const may = '2026-05-01'
const clock = () => new Date('2026-05-10T14:00Z')
const zero = { startDebit: 0n, startCredit: 0n, debit: 0n, credit: 0n, endDebit: 0n, endCredit: 0n }

async function corrected(dir?: string) {
  const store = await openStore(dir, clock)
  await seedJournal(store)
  await seedChange(store, { kind: 'period', start: may, end: '2026-05-31' })
  await seedChange(store, { kind: 'lock', start: april, reason: 'Reviewed April' })
  const locked = trialBalance(await store.company.books(), april)
  await seedChange(store, { kind: 'reverse', date: may, original: 6, reason: 'Duplicate expense' })
  return { store, locked }
}

function summary(books: Books, scope: string) {
  const report = trialBalance(books, scope)
  if (!report) throw new Error('Expected a trial balance for ' + scope)
  return {
    report,
    account: (code: string) => report.rows.find(row => row.code === code),
    sources: (code: string) => report.rows.find(row => row.code === code)?.sources.map(row => row.revision),
  }
}

test('ACC-007 the opening is carried once, the April expense is locked and its May reversal is traceable', async () => {
  const { store, locked } = await corrected()
  onTestFinished(() => store.close())
  const books = await store.company.books()
  const initial = summary(books, 'opening')
  const broughtForward = { ...zero, startDebit: 100000n, startCredit: 100000n, endDebit: 100000n, endCredit: 100000n }
  expect(initial.report.total).toEqual(broughtForward)
  expect(initial.sources('1100')).toEqual([5])
  const expense = summary(books, april)
  expect(expense.report).toEqual({ ...locked, revision: books.revision })
  expect(expense.report.locked).toBe(true)
  expect(expense.account('1100')).toMatchObject({ name: 'Bank', start: 100000n, debit: 0n, credit: 12550n, end: 87450n })
  expect(expense.account('3000')).toMatchObject({ name: 'Capital', start: -100000n, end: -100000n })
  expect(expense.account('5000')).toMatchObject({ name: 'Packaging', start: 0n, debit: 12550n, end: 12550n })
  expect(expense.sources('5000')).toEqual([6])
  const correction = summary(books, may)
  expect(correction.report.locked).toBe(false)
  expect(correction.account('1100')).toMatchObject({ start: 87450n, debit: 12550n, credit: 0n, end: 100000n })
  expect(correction.account('5000')).toMatchObject({ start: 12550n, debit: 0n, credit: 12550n, end: 0n })
  expect(correction.sources('5000')).toEqual(expect.arrayContaining([6, 9]))
  const totals = { ...broughtForward, debit: 12550n, credit: 12550n }
  expect(expense.report.total).toEqual(totals)
  expect(correction.report.total).toEqual(totals)
})

test('ACC-007 trial balances survive restart and repeated reads leave the books, audit, stock and POS intact', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'trial-balance-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const { store } = await corrected(dir)
  const before = await store.company.books()
  const activity = await store.activity.read({ search: '' })
  const inventory = await store.inventory.read()
  const sales = await store.today()
  const expected = trialBalance(before, may)
  await store.close()
  const restarted = await openStore(dir, clock)
  onTestFinished(() => restarted.close())
  const snapshot = await restarted.company.books()
  expect(trialBalance(snapshot, may)).toEqual(expected)
  expect(trialBalance(snapshot, may)).toEqual(expected)
  expect(snapshot).toEqual(before)
  expect(await restarted.company.books()).toEqual(before)
  expect(await restarted.activity.read({ search: '' })).toEqual(activity)
  expect(await restarted.inventory.read()).toEqual(inventory)
  expect(await restarted.today()).toEqual(sales)
}, 60_000)

test('ACC-007 missing data is distinct from an empty period, and unrelated companies cannot affect the total', async () => {
  const store = await openStore()
  onTestFinished(() => store.close())
  expect(trialBalance(await store.company.books(), 'opening')).toBeUndefined()
  await seedBooks(store)
  const empty = await store.company.books()
  expect(trialBalance(empty, may)).toBeUndefined()
  expect(summary(empty, april).report.total).toEqual(zero)
  const foreign = { ...empty.entries[2], companyId: randomUUID(), revision: 5,
    change: { kind: 'period' as const, start: may, end: '2026-05-31' } }
  expect(trialBalance({ ...empty, entries: [...empty.entries, foreign] }, may)).toBeUndefined()
})

test('ACC-007 repeated safe postings preserve the last paisa beyond safe number totals', async () => {
  const store = await openStore()
  onTestFinished(() => store.close())
  await seedBooks(store)
  const amounts = [Number.MAX_SAFE_INTEGER, 2]
  for (const paise of amounts) {
    await seedChange(store, {
      kind: 'journal', narration: 'Precision test', date: april,
      lines: [{ code: '1100', side: 'debit', paise }, { code: '3000', side: 'credit', paise }],
    })
  }
  const period = summary(await store.company.books(), april)
  const sum = 9007199254740993n
  expect(period.report.total).toEqual({ ...zero, debit: sum, credit: sum, endDebit: sum, endCredit: sum })
  expect(period.account('1100')?.end).toBe(sum)
  expect(period.account('3000')?.end).toBe(-sum)
})
