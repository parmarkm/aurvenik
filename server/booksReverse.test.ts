import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { reversedPosting } from '../shared/books/reverse'
import { journal, opening, seedJournal } from '../tests/books-posting'
import { openStore } from './store'

const actor = 'fixture-owner'
const reverse = { kind: 'reverse' as const, original: 6, date: '2026-04-08', reason: 'Duplicate expense' }

async function fixture() {
  const store = await openStore()
  onTestFinished(() => store.close())
  const { id: companyId } = await seedJournal(store)
  const input = { companyId, id: randomUUID(), revision: 6, change: reverse }
  return { input, store }
}

test('ACC-005 linked correction derives the opposite sides once under concurrent retry', async () => {
  const { store, input } = await fixture()
  const before = await store.company.books()
  const submit = () => store.company.saveBook(input, actor)
  const [saved, replay] = await Promise.all([submit(), submit()])
  expect(saved).toMatchObject({ ...input, actor, revision: 7 })
  expect(replay).toEqual(saved)
  const { entries } = await store.company.books()
  expect(entries).toEqual([...before.entries, saved])
  expect(entries[5]).toMatchObject({ revision: reverse.original, change: journal })
  expect(reversedPosting(entries, reverse)).toMatchObject({
    date: reverse.date, lines: [
      { code: '5000', side: 'credit', paise: 12550 },
      { code: '1100', side: 'debit', paise: 12550 },
    ],
  })
  const audit = await store.activity.read({ search: input.id })
  expect(audit.events).toMatchObject([{ actor, details: 'reverse · entry 7' }])
  expect(JSON.stringify(audit)).not.toContain(reverse.reason)
})

test('ACC-005 rejects invalid targets, dates, substituted lines and repeated reversals', async () => {
  const { store, input } = await fixture()
  const submit = (revision: number, fields: object) => store.company.saveBook({
    ...input, id: randomUUID(), revision, change: { ...reverse, ...fields },
  }, actor)
  for (const fields of [{ original: 0 }, { original: 2 }, { original: 3 }, { original: 42 }, { reason: ' ' },
    { date: '2026-04-05' }, { date: '2026-05-01' }, { lines: [] }]) {
    await expect(submit(6, fields)).rejects.toMatchObject({ statusCode: 400 })
  }
  const results = await Promise.allSettled([submit(6, {}), submit(6, { reason: 'Incorrect invoice' })])
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
  for (const original of [6, 7]) await expect(submit(7, { original })).rejects.toMatchObject({ statusCode: 400 })
  await submit(7, { original: 5, reason: 'Incorrect opening' })
  const { entries } = await store.company.books()
  expect(entries[4].change).toEqual(opening)
  expect(entries[7].change).toMatchObject({ kind: 'reverse', original: 5 })
})
