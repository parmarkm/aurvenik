import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { BookChange, BookInput } from '../shared/books'
import { parsePaise, posting, totals, type Posting } from '../shared/books/posting'
import { openStore } from './store'

const day = '2026-04-01'
const period = { kind: 'period', start: day, end: '2026-04-30' } as const
const debit = { code: '1100', side: 'debit', paise: 100000 } as const
const credit = { code: '3000', side: 'credit', paise: 100000 } as const
const opening: Posting = { kind: 'opening', date: day, narration: 'Practice cutover', lines: [debit, credit] }

async function setup() {
  const store = await openStore()
  onTestFinished(() => store.close())
  const { id: companyId } = await store.company.create({
    id: randomUUID(), expected: null, companyType: 'private-limited', legalName: 'Example Foods Private Limited',
  }, 'owner')
  const save = (input: BookInput) => store.company.saveBook(input, 'owner')
  const proposal = (revision: number, change: BookChange) => ({ id: randomUUID(), companyId, revision, change })
  await save(proposal(0, { kind: 'account', code: '1100', category: 'asset', name: 'Bank' }))
  await save(proposal(1, { kind: 'account', code: '3000', category: 'equity', name: 'Capital' }))
  return { save, proposal, store }
}

test('ACC-003 INR converts exactly to positive integer paise without rounding', () => {
  expect(parsePaise('.01')).toBe(1)
  expect(parsePaise(' 1.1 ')).toBe(110)
  expect(parsePaise('1.15')).toBe(115)
  expect(parsePaise('1000')).toBe(100000)
  expect(parsePaise('90071992547409.91')).toBe(Number.MAX_SAFE_INTEGER)
  for (const value of ['0', '-1', '.001', '2.', '1e2', '₹1', '90071992547409.92', '1,000', '']) {
    expect(parsePaise(value)).toBeUndefined()
  }
  for (const paise of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, Infinity, NaN]) {
    expect(posting.safeParse({ ...opening, lines: [{ ...debit, paise }, { ...credit, paise }] }).success).toBe(false)
  }
})

test('ACC-003 Bank and Capital post once and preserve the cutover after retry', async () => {
  const { store, save, proposal } = await setup()
  await expect(save(proposal(2, opening))).rejects.toMatchObject({ statusCode: 400 })
  await save(proposal(2, period))
  const input = proposal(3, opening)
  const [saved, retry] = await Promise.all([save(input), save(input)])
  expect(retry).toEqual(saved)
  expect(saved).toMatchObject({ change: opening, actor: 'owner', revision: 4 })
  await expect(save(proposal(4, opening))).rejects.toThrow(/already/)
  await expect(save(proposal(4, { ...period, start: '2026-03-01', end: '2026-03-31' }))).rejects.toThrow(/before/)
  await save(proposal(4, { ...period, start: '2026-05-01', end: '2026-05-31' }))
  expect(await save(input)).toEqual(saved)
  expect((await store.company.books()).entries.at(3)).toEqual(saved)
  const activity = await store.activity.read({ search: input.id })
  expect(activity.events).toMatchObject([{ details: 'opening · entry 4' }])
  expect(JSON.stringify(activity)).not.toContain(opening.narration)
})

function invalidOpenings(): Posting[] {
  return [
    { ...opening, date: '2026-04-02' }, { ...opening, narration: ' ' },
    { ...opening, lines: [debit] }, { ...opening, lines: [debit, { ...credit, side: 'debit' }] },
    { ...opening, lines: [debit, { ...credit, code: '9999' }] },
    { ...opening, lines: [debit, { ...credit, paise: 99999 }] },
    { ...opening, lines: [debit, { ...credit, code: debit.code }] },
  ]
}

test('ACC-003 refuses invalid lines without altering balances and accepts a balanced split', async () => {
  const { store, save, proposal } = await setup()
  await save(proposal(2, period))
  await save(proposal(3, { kind: 'account', code: '1000', category: 'asset', name: 'Cash' }))
  for (const invalid of invalidOpenings()) {
    await expect(save(proposal(4, invalid))).rejects.toMatchObject({ statusCode: 400 })
  }
  const cash = { ...debit, code: '1000', paise: 1 }
  const unsafe = [{ ...debit, paise: Number.MAX_SAFE_INTEGER }, cash, credit]
  await expect(save(proposal(4, { ...opening, lines: unsafe }))).rejects.toThrow(/too large/)
  expect((await store.company.books()).revision).toBe(4)
  const split = [{ ...debit, paise: 99999 }, cash, credit]
  expect(totals(split)).toEqual({ debit: 100000, credit: 100000 })
  expect((await save(proposal(4, { ...opening, lines: split }))).change).toEqual({ ...opening, lines: split })
})
