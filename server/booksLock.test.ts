import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { BookChange } from '../shared/books'
import { journal, opening, seedBooks, seedChange, seedOpening } from '../tests/books-posting'
import { openStore } from './store'

const actor = 'fixture-owner'
const lock = { kind: 'lock' as const, start: '2026-04-01', reason: 'April verified' }
const may = { kind: 'period' as const, start: '2026-05-01', end: '2026-05-31' }

async function fixture(seed: typeof seedBooks) {
  const store = await openStore(undefined, () => new Date('2026-04-30T11:00Z'))
  onTestFinished(() => store.close())
  const company = await seed(store)
  const input = (revision: number, change: BookChange) => ({ id: randomUUID(), revision, companyId: company.id, change })
  const add = (change: BookChange) => seedChange(store, change)
  return { store, input, add }
}

test('ACC-006 an empty locked period refuses openings, earlier periods and repeated or out-of-order locks', async () => {
  const { store, add } = await fixture(seedBooks)
  await add(may)
  for (const change of [{ ...lock, reason: ' ' }, { ...lock, start: '2026-04-02' }, { ...lock, start: may.start }]) {
    await expect(add(change)).rejects.toMatchObject({ statusCode: 400 })
  }
  await add(lock)
  await expect(add(opening)).rejects.toMatchObject({ statusCode: 400 })
  await expect(add(lock)).rejects.toMatchObject({ statusCode: 400 })
  const earlier = { ...may, start: '2026-03-01', end: '2026-03-31' }
  await expect(add(earlier)).rejects.toMatchObject({ statusCode: 400 })
  await add({ ...lock, start: may.start })
  expect((await store.company.books()).revision).toBe(7)
})

test('ACC-006 locking is atomic, suppresses new postings and still returns exact prior approvals', async () => {
  const { store, input, add } = await fixture(seedOpening)
  const close = await store.closing.view(false)
  const original = input(5, journal)
  const saved = await store.company.saveBook(original, actor)
  const approval = input(6, lock)
  const submit = () => store.company.saveBook(approval, actor)
  const [accepted, replay] = await Promise.all([submit(), submit()])
  expect(replay).toEqual(accepted)
  expect(accepted).toMatchObject({ revision: 7, actor, change: lock })
  const audit = await store.activity.read({ search: approval.id })
  expect(audit.events).toMatchObject([{ actor, details: 'lock · entry 7' }])
  expect(JSON.stringify(audit)).not.toContain(lock.reason)
  await expect(store.company.saveBook(input(6, journal), actor)).rejects.toMatchObject({ statusCode: 409 })
  await expect(add(journal)).rejects.toMatchObject({ statusCode: 400 })
  expect(await store.company.saveBook(original, actor)).toEqual(saved)
  expect(await store.closing.view(false)).toEqual(close)
})

test('ACC-006 the correction to a locked original must be dated in an open period', async () => {
  const { store, add } = await fixture(seedOpening)
  const original = await add(journal)
  await add(lock)
  await add(may)
  const before = await store.company.books()
  const reverse = { kind: 'reverse' as const, original: original.revision, reason: 'Supplier adjustment' }
  await expect(add({ ...reverse, date: '2026-04-30' })).rejects.toMatchObject({ statusCode: 400 })
  const correction = await add({ ...reverse, date: may.start })
  expect(correction.change).toEqual({ ...reverse, date: may.start })
  expect((await store.company.books()).entries).toEqual([...before.entries, correction])
})
