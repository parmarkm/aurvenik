import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { BookChange, BookInput } from '../../shared/books'
import { payablePosting } from '../../shared/books/reverse'
import { appendAccounts, appendPayableJournal, booksStore, createBooks, lockBooks, readBooks } from './books'
import { companyStore, createCompany } from './company'

const owner = 'fixture-owner'
const at = '2026-04-01T14:43:12.000Z'
const clock = () => new Date(at)
const date = '2026-04-01'
const period = { kind: 'period', start: date, end: '2026-04-30' } as const
const chart = [
  { kind: 'account', code: 'STOCK', name: 'Material inventory', category: 'asset' },
  { kind: 'account', code: 'DUE', name: 'Supplier payables', category: 'liability' },
] as const

async function prepare() {
  const client = new PGlite()
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await db.execute(createCompany)
  await db.execute(createBooks)
  const company = await companyStore(db, clock).create({
    id: randomUUID(), expected: null, legalName: 'Practice Foods', companyType: 'private-limited',
  }, owner)
  const { books, saveBook } = booksStore(db, clock)
  const command = (revision: number, change: BookChange): BookInput =>
    ({ id: randomUUID(), companyId: company.id, revision, change })
  await saveBook(command(0, period), owner)
  await db.transaction(async tx => {
    await lockBooks(tx)
    const before = await readBooks(tx)
    await expect(appendAccounts(tx, before, chart, owner, at)).resolves.toMatchObject([{ revision: 2 }, { revision: 3 }])
    expect(before.entries).toHaveLength(1)
  })
  return { books, db, command, saveBook }
}

type Fixture = Awaited<ReturnType<typeof prepare>>

function source({ db, command }: Fixture) {
  const input = command(3, {
    kind: 'journal', date, narration: 'Invoice allocation', lines: [
      { side: 'debit', code: 'STOCK', paise: 118000 }, { side: 'credit', code: 'DUE', paise: 118000 },
    ],
  })
  function post(payload: BookInput, interrupt = false) {
    return db.transaction(async tx => {
      await lockBooks(tx)
      const saved = await appendPayableJournal(tx, payload, owner, at)
      if (interrupt) throw new Error('Interrupted payable record')
      return saved
    })
  }
  return { input, post }
}

test('AP-01,11 keep account setup atomic, reject stale chart and disallow forged sources', async () => {
  const fixture = await prepare()
  const { books, saveBook, command, db } = fixture
  const { input, post } = source(fixture)
  const before = await books()
  const extra = { ...chart[0], code: 'PENDING', name: 'Pending' }
  await expect(db.transaction(tx => appendAccounts(tx, before, [extra, chart[1]], owner, at))).rejects.toThrow(/code/)
  expect(await books()).toEqual(before)
  await expect(post(command(3, period))).rejects.toThrow(/journal/)
  await expect(saveBook({ ...input, change: Object.assign({}, input.change, { source: 'payables' }) }, owner))
    .rejects.toThrow(/approval/)
  const manual = await saveBook(input, owner)
  expect(payablePosting(manual.change)).toBe(false)
  await expect(db.transaction(tx => appendAccounts(tx, before, [extra], owner, at))).rejects.toThrow(/Reload/)
  await expect(post(input)).rejects.toThrow(/already used/)
  await expect(post({ ...input, id: randomUUID() })).rejects.toThrow(/Reload/)
  const reverse = command(4, { kind: 'reverse', original: 4, date, reason: 'Correct' })
  await expect(saveBook(reverse, owner)).resolves.toMatchObject({ revision: 5 })
}, 60000)

test('AP-11 roll back on interrupted supplier update and block standalone reversals of linked journals', async () => {
  const fixture = await prepare()
  const { input, post } = source(fixture)
  const { books, saveBook, command } = fixture
  const before = await books()
  await expect(post(input, true)).rejects.toThrow(/Interrupted/)
  expect(await books()).toEqual(before)
  const posted = await post(input)
  expect(payablePosting(posted.change)).toBe(true)
  expect((await books()).entries.at(-1)).toEqual(posted)
  await expect(saveBook(input, owner)).rejects.toThrow(/another proposal/)
  const reverse = command(4, { kind: 'reverse', original: 4, date, reason: 'Correct' })
  await expect(saveBook(reverse, owner)).rejects.toThrow(/Payables/)
  const lock = command(4, { kind: 'lock', start: date, reason: 'Closed' })
  await saveBook(lock, owner)
  await expect(post(command(5, input.change))).rejects.toThrow(/locked/)
  expect((await books()).entries).toHaveLength(5)
}, 60000)
