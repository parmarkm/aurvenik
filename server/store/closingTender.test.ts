import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { closeClock, cutoff, seedCollections } from '../../tests/tenderFixture'
import type { ClosingPreview } from '../../shared/closing'
import { saveClose } from './closingRows'
import { openStore } from './index'

async function fixture() {
  const path = await mkdtemp(join(tmpdir(), 'tender-close-'))
  onTestFinished(() => rm(path, { force: true, recursive: true }))
  const open = () => openStore(path, closeClock)
  return { path, open }
}

function counts({ day, cash, version }: ClosingPreview) {
  return { day, id: randomUUID(), cash, version, counts: {} }
}

async function firstClose({ path, open }: Awaited<ReturnType<typeof fixture>>) {
  const initial = await open()
  try { await initial.closing.saveSettings({ cutoff: '02:00', secondSigner: 'owner' }) }
  finally { await initial.close() }
  await seedCollections(path, [
    { total: 30000, tender: { cash: 10000, upi: 20000 } },
    { total: 10500, billing: 'credit' },
    { total: 444, tender: { card: 444 }, createdAt: cutoff },
  ])
  const store = await open()
  try {
    const { preview } = await store.closing.view(false)
    expect(preview).toMatchObject({ day: '2026-12-13', cash: 10000, orders: 1, creditOrders: 1,
      tenders: { cash: 10000, upi: 20000, card: 0 } })
    const input = counts(preview)
    const [original, retry] = await Promise.all([store.closing.submit(input, 'cashier'), store.closing.submit(input, 'cashier')])
    expect(retry).toEqual(original)
    expect((await store.today()).sales).toMatchObject([{ total: 30000 }])
    expect((await store.today()).sales[0].tender).toEqual({ cash: 10000, upi: 20000 })
    return original
  } finally { await store.close() }
}

test('PAY-01A/C · a late card payment requires a fresh sign-off even when the drawer does not change', async () => {
  const sample = await fixture()
  const original = await firstClose(sample)
  await seedCollections(sample.path, [{ total: 5000, tender: { card: 5000 } }])
  const store = await sample.open()
  try {
    const { input: { day, id } } = original
    await expect(store.closing.sign(day, 'owner', id)).rejects.toMatchObject({ statusCode: 409 })
    const { record, recount, lateSales } = await store.closing.review(day)
    expect(record).toEqual(original)
    expect(recount).toMatchObject({ cash: 10000, orders: 2, tenders: { cash: 10000, upi: 20000, card: 5000 } })
    expect(lateSales).toMatchObject([{ total: 5000 }])
    const input = { ...counts(recount!), replaces: id }
    await store.closing.submit(input, 'cashier')
    await expect(store.closing.sign(day, 'cashier', input.id)).rejects.toMatchObject({ statusCode: 403 })
    const [signed, repeat] = await Promise.all([
      store.closing.sign(day, 'owner', input.id), store.closing.sign(day, 'owner', input.id),
    ])
    expect(repeat).toEqual(signed)
    expect(signed.preview).toEqual(recount)
    expect((await store.closing.review(day)).history).toEqual([original])
  } finally { await store.close() }
}, 60_000)

async function legacy({ path, open }: Awaited<ReturnType<typeof fixture>>) {
  await seedCollections(path, [{ total: 12000 }])
  const store = await open()
  const day = '2026-12-14'
  try {
    await store.closing.saveSettings({ cutoff: '00:00', secondSigner: 'owner' })
    expect((await store.closing.view(false)).preview.tenders).toEqual({ cash: 12000, upi: 0, card: 0 })
  } finally { await store.close() }
  const preview = { day, cutoff: '00:00', version: '0'.repeat(64), secondSigner: 'owner', cash: 12000, orders: 1, stock: [] }
  const record = { input: counts(preview), preview, submittedAt: closeClock().toISOString(), submittedBy: 'cashier' }
  const client = new PGlite(path)
  try { await saveClose(drizzle(client), record) } finally { await client.close() }
  return record
}

test('PAY-01C · an older submitted close can be reviewed, signed and replayed without rewriting its totals', async () => {
  const sample = await fixture()
  const original = await legacy(sample)
  const store = await sample.open()
  try {
    const { day, id } = original.input
    const view = await store.closing.review(day)
    expect(view.record).toEqual(original)
    expect(view.recount).toBeUndefined()
    const signed = await store.closing.sign(day, 'owner', id)
    expect(signed.preview).toEqual(original.preview)
    expect(await store.closing.submit(original.input, 'cashier')).toEqual(signed)
  } finally { await store.close() }
}, 60_000)

test('PAY-01A · an incomplete allocation blocks signing and a fresh preview', async () => {
  const sample = await fixture()
  const { input } = await firstClose(sample)
  await seedCollections(sample.path, [{ total: 30000, tender: { cash: 10000 } }])
  const store = await sample.open()
  try {
    await expect(store.closing.review(input.day)).rejects.toMatchObject({ statusCode: 409 })
    await expect(store.closing.sign(input.day, 'owner', input.id)).rejects.toMatchObject({ statusCode: 409 })
    expect((await store.closing.saved(input.day))?.signature).toBeUndefined()
  } finally { await store.close() }
}, 60_000)
