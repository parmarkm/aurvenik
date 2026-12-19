import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import type { BookChange } from '../shared/books'
import { openStore } from './store'

const clock = () => new Date('2026-04-10T11:00Z')
const debit = { code: '5000', side: 'debit', paise: 12550 } as const
const credit = { code: '1100', side: 'credit', paise: 12550 } as const
const journal = { kind: 'journal' as const, date: '2026-04-06', narration: 'Packaging purchase', lines: [debit, credit] }

async function fixture(dir?: string) {
  const store = await openStore(dir, clock)
  const company = await store.company.create({
    id: randomUUID(), expected: null, companyType: 'private-limited', legalName: 'Example Foods Private Limited',
  }, 'owner')
  const input = (revision: number, change: BookChange) => ({ id: randomUUID(), revision, change, companyId: company.id })
  const post = (revision: number, change: BookChange) => store.company.saveBook(input(revision, change), 'owner')
  await post(0, { kind: 'account', code: '5000', category: 'expense', name: 'Packaging' })
  await post(1, { kind: 'account', code: '1100', category: 'asset', name: 'Bank' })
  await post(2, { kind: 'period', start: '2026-04-01', end: '2026-04-30' })
  await post(3, { kind: 'period', start: '2026-06-01', end: '2026-06-30' })
  return { store, input, post }
}

test('ACC-004 retry after restart and a second deliberate ₹125.50 journal preserve stock and sales', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'journal-retry-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const { store, input } = await fixture(dir)
  const first = input(4, journal)
  const inventory = await store.inventory.read()
  const sales = await store.today()
  await store.company.saveBook(first, 'owner')
  await store.close()
  const reopened = await openStore(dir, clock)
  onTestFinished(() => reopened.close())
  const restored = await reopened.company.saveBook(first, 'owner')
  expect(restored).toEqual({ ...first, revision: 5, at: clock().toISOString(), actor: 'owner' })
  const second = await reopened.company.saveBook(input(5, journal), 'owner')
  expect(second).toMatchObject({ revision: 6, change: journal })
  expect((await reopened.company.books()).entries.slice(4)).toEqual([restored, second])
  const audit = await reopened.activity.read({ search: first.id })
  expect(audit.events).toMatchObject([{ details: 'journal · entry 5' }])
  expect(JSON.stringify(audit)).not.toContain(journal.narration)
  expect(await reopened.inventory.read()).toEqual(inventory)
  expect(await reopened.today()).toEqual(sales)
}, 60_000)

test('ACC-004 gaps, stale reviews, unbalanced entries and late openings fail without changing history', async () => {
  const { store, post } = await fixture()
  onTestFinished(() => store.close())
  await expect(post(3, journal)).rejects.toMatchObject({ statusCode: 409 })
  await expect(post(4, { ...journal, date: '2026-05-12' })).rejects.toMatchObject({ statusCode: 400 })
  const short = { ...journal, lines: [debit, { ...credit, paise: 12549 }] }
  await expect(post(4, short)).rejects.toMatchObject({ statusCode: 400 })
  await post(4, journal)
  const late = { ...journal, kind: 'opening' as const, date: '2026-04-01' }
  await expect(post(5, late)).rejects.toMatchObject({ statusCode: 400 })
  expect((await store.company.books()).revision).toBe(5)
  await post(5, { ...journal, date: '2026-06-30' })
})
