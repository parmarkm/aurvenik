import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { BookInput } from '../../shared/books'
import { installActivity } from './activity'
import { openStore } from './index'
import { booksStore } from './books'

async function interruptAudit(dir: string, input: BookInput) {
  const client = new PGlite(dir)
  try {
    const db = drizzle(client)
    const clock = () => new Date()
    await installActivity(db, clock)
    await client.exec(`ALTER TABLE operator_activity ADD CONSTRAINT interrupt_books
      CHECK (action <> 'Company books updated')`)
    await expect(booksStore(db, clock).saveBook(input, 'owner')).rejects.toThrow()
    await client.exec('ALTER TABLE operator_activity DROP CONSTRAINT interrupt_books')
  } finally {
    await client.close()
  }
}

async function initialize(dir: string): Promise<BookInput> {
  const store = await openStore(dir)
  const company = await store.company.create({
    id: randomUUID(), expected: null, companyType: 'private-limited', legalName: 'Practice Private Limited',
  }, 'owner')
  await store.close()
  return { id: randomUUID(), companyId: company.id, revision: 0,
    change: { kind: 'account', code: '1100', name: 'Bank', category: 'asset' } }
}

test('ACC-001 interrupted activity rolls back an account and both accounts survive retry and restart', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'books-rollback-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const input = await initialize(dir)
  await interruptAudit(dir, input)
  const store = await openStore(dir)
  expect(await store.company.books()).toMatchObject({ revision: 0, entries: [] })
  expect((await store.activity.read({ search: input.id })).events).toEqual([])
  const bank = await store.company.saveBook(input, 'owner')
  const capital = await store.company.saveBook({
    ...input, id: randomUUID(), revision: 1, change: { kind: 'account', code: '3000', name: 'Capital', category: 'equity' },
  }, 'owner')
  await store.close()
  const reopened = await openStore(dir)
  onTestFinished(() => reopened.close())
  expect(await reopened.company.saveBook(input, 'owner')).toEqual(bank)
  expect(await reopened.company.books()).toMatchObject({ revision: 2, entries: [bank, capital] })
  expect((await reopened.activity.read({ search: input.id })).events).toHaveLength(1)
}, 60_000)
