import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { validateChange, type BookChange, type BookInput } from '../../shared/books'
import { billingPosting, payablePosting } from '../../shared/books/reverse'
import { journal, missingAccounts, suggestedCodes } from '../../shared/billingJournal'
import { appendAccounts, appendBillingJournal, booksStore, createBooks, lockBooks, readBooks, readPostingBooks } from './books'
import { companyStore, createCompany } from './company'

const actor = 'owner'
const at = '2026-04-01T08:12:13.000Z'
const date = '2026-04-01'
const clock = () => new Date(at)
const period = { kind: 'period', start: date, end: '2026-04-30' } as const

async function prepare() {
  const client = new PGlite()
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await db.execute(createCompany)
  await db.execute(createBooks)
  const company = await companyStore(db, clock).create({
    id: randomUUID(), expected: null, legalName: 'Practice Foods', companyType: 'private-limited',
  }, actor)
  const { books, saveBook } = booksStore(db, clock)
  const command = (revision: number, change: BookChange): BookInput =>
    ({ id: randomUUID(), companyId: company.id, revision, change })
  await saveBook(command(0, period), actor)
  await db.transaction(async tx => {
    await lockBooks(tx)
    const before = await readBooks(tx)
    await appendAccounts(tx, before, missingAccounts(before, suggestedCodes), actor, at)
  })
  return { books, db, command, saveBook }
}

function issue(db: Awaited<ReturnType<typeof prepare>>['db'], input: BookInput, interrupt = false) {
  return db.transaction(async tx => {
    await lockBooks(tx)
    const result = await appendBillingJournal(tx, input, actor, at)
    if (interrupt) throw new Error('Interrupted invoice')
    return result
  })
}

const tax = { cgst: 0, sgst: 0, utgst: 0, igst: 500, cess: 0 }
const totals = { tax, base: 10000, supplier: 10500, payable: 10500, recipient: 0, rounding: 0 }
const invoice = { date, number: 'INV-1', kind: 'invoice', settlement: 'credit', totals } as const

test('POS-03/04 · billing reads the complete chart and locks without fetching journal bodies', async () => {
  const { books, db, command, saveBook } = await prepare()
  const before = await books()
  expect(await readPostingBooks(db)).toEqual(before)
  const proposal = journal(before, suggestedCodes, invoice)
  const posted = await issue(db, command(before.revision, proposal))
  const projected = await readPostingBooks(db)
  expect(projected).toEqual({ ...before, revision: posted.revision })
  expect(journal(projected, suggestedCodes, invoice)).toEqual(journal(await books(), suggestedCodes, invoice))
  const invalid = { ...proposal, lines: proposal.lines.map(line => ({ ...line, code: 'UNKNOWN' })) }
  expect(validateChange(projected.entries, invalid)).toMatch(/existing account/)
  expect(validateChange(projected.entries, { ...proposal, date: '2026-05-01' })).toMatch(/open accounting period/)
  await expect(issue(db, command(before.revision, proposal))).rejects.toThrow(/Reload/)
  const locked = await saveBook(command(posted.revision, { kind: 'lock', start: date, reason: 'Close' }), actor)
  const restricted = await readPostingBooks(db)
  expect(restricted).toEqual({ ...before, revision: locked.revision, entries: [...before.entries, locked] })
  expect(validateChange(restricted.entries, proposal)).toMatch(/locked/)
  await expect(issue(db, command(locked.revision, proposal))).rejects.toThrow(/locked/)
  expect((await books()).entries).toEqual([...before.entries, posted, locked])
}, 60000)

test('SAL-04/09 guard the source, roll back interrupted issue and require corrections through Billing', async () => {
  const { books, db, command, saveBook } = await prepare()
  const before = await books()
  const proposal = journal(before, suggestedCodes, invoice)
  const input = command(before.revision, proposal)
  const forged = { ...proposal, source: 'billing' }
  await expect(saveBook(command(before.revision, forged), actor)).rejects.toThrow(/approval/)
  await expect(issue(db, command(before.revision, period))).rejects.toThrow(/journal/)
  await expect(issue(db, input, true)).rejects.toThrow(/Interrupted/)
  expect(await books()).toEqual(before)
  const posted = await issue(db, input)
  expect(billingPosting(posted.change)).toBe(true)
  expect(payablePosting(posted.change)).toBe(false)
  await expect(issue(db, input)).rejects.toThrow(/already used/)
  await expect(saveBook(input, actor)).rejects.toThrow(/another proposal/)
  await expect(issue(db, command(before.revision, proposal))).rejects.toThrow(/Reload/)
  const reverse = command(posted.revision, { kind: 'reverse', original: posted.revision, date, reason: 'Return' })
  await expect(saveBook(reverse, actor)).rejects.toThrow(/Billing/)
  expect((await books()).entries.at(-1)).toEqual(posted)
  const locked = await saveBook(command(posted.revision, { kind: 'lock', start: date, reason: 'Close' }), actor)
  await expect(issue(db, command(locked.revision, proposal))).rejects.toThrow(/locked/)
}, 60000)
