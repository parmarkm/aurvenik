import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { latestSuppliers, procurementSchema, procurementStatus, type ProcurementInput } from '../../../shared/procurement'
import { openStore } from '../index'

const clock = () => new Date('2026-12-18T18:29:59Z')
const supplier = 'Oven & Co'
const profile = { action: 'supplier' as const, active: true, supplier, gstin: '09ABCDE1234F1Z5' }
const flour = { code: 'ING-0001', quantity: 5_000 }
const bag = { code: 'PKG-0001', quantity: 25 }
const lines = [{ ...flour, amount: 17_500, tax: 875 }, { ...bag, amount: 2_500, tax: 125 }]
const quote = { action: 'quote' as const, supplier, lines, date: '2026-12-18', reference: 'Q/01' }
const order = { action: 'order' as const, supplier, lines }
const conflict = { statusCode: 409 }
const invalid = { statusCode: 400 }

async function fixture() {
  const store = await openStore(undefined, clock)
  onTestFinished(() => store.close())
  const save = (input: ProcurementInput) => store.procurement.save(input, 'owner')
  await save({ ...profile, operationId: randomUUID() })
  const raise = (neededBy?: string) => save({
    operationId: randomUUID(), action: 'indent', lines: [bag, flour], neededBy,
  })
  const close = (targetId: string) => save({ action: 'close', targetId, reason: 'Cancelled', operationId: randomUUID() })
  return { store, save, raise, close }
}

test('strict quotation values reject unsafe prices, duplicate normalized codes and server-controlled metadata', () => {
  const parse = (extra: unknown) => procurementSchema.safeParse(extra).success
  const input = { ...quote, operationId: randomUUID() }
  expect(parse(input)).toBe(true)
  for (const change of [
    { lines: [] }, { lines: [...lines, { ...lines[0], code: 'ing-0001' }] },
    { validUntil: '2026-12-17' }, { actor: 'owner' }, { number: 45 }, { reference: ' \nQ/01' },
    ...[{ amount: 1.5 }, { tax: -1 }, { amount: 0 }, { quantity: 0.2 }, { qty: 10 }, { lot: 'A' }]
      .map(item => ({ lines: [{ ...lines[0], ...item }] })),
  ]) expect(parse({ ...input, ...change })).toBe(false)
})

test('profile identity, revision and actor prevent stale edits and survive restart without duplicate activity', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-terms-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true, maxRetries: 2 }))
  const store = await openStore(dir, clock)
  const input = { ...profile, operationId: randomUUID() }
  const save = () => store.procurement.save(input, 'owner')
  const [first, retry] = await Promise.all([save(), save()]).finally(() => store.close())
  expect(retry).toEqual(first)
  const reopened = await openStore(dir, clock)
  onTestFinished(() => reopened.close())
  const post = (command: ProcurementInput) => reopened.procurement.save(command, 'owner')
  await expect(reopened.procurement.save(input, 'chef')).rejects.toMatchObject(conflict)
  await expect(post({ ...input, active: false })).rejects.toMatchObject(conflict)
  await expect(post({ ...input, operationId: randomUUID(), supplier: ' OVEN &  co' })).rejects.toMatchObject(conflict)
  await expect(post({ ...input, operationId: randomUUID(), supplier: 'Elsewhere' })).rejects.toMatchObject(conflict)
  const update = { ...input, operationId: randomUUID(), previousId: input.operationId, active: false }
  const archived = await post(update)
  await expect(post({ ...update, operationId: randomUUID(), active: true })).rejects.toMatchObject(conflict)
  await expect(post({ ...quote, operationId: randomUUID() })).rejects.toMatchObject(conflict)
  expect(await post(input)).toEqual(first)
  expect(latestSuppliers((await reopened.materialBook()).procurement)).toEqual([archived])
  expect((await reopened.activity.read({ search: input.operationId })).events).toHaveLength(2)
}, 45_000)

test('quotes and orders require matching quantities and terms, with one winning PO per indent and zero stock effects', async () => {
  const { store, save, raise, close } = await fixture()
  const indent = await raise('2026-12-18')
  const indentId = indent.operationId
  const input = { ...quote, operationId: randomUUID(), indentId, validUntil: '2026-12-18' }
  const a = await save(input)
  await expect(save({ ...input, operationId: randomUUID(), reference: 'q / 01' })).rejects.toMatchObject(conflict)
  const other = { ...input, operationId: randomUUID(), reference: 'Q-02' }
  await expect(save({ ...other, lines: lines.slice(0, 1) })).rejects.toMatchObject(conflict)
  const b = await save(other)
  const accepted = { ...order, operationId: randomUUID(), indentId, quoteId: a.operationId }
  await expect(save({ ...accepted, indentId: undefined })).rejects.toMatchObject(conflict)
  await expect(save({ ...accepted, lines: [{ ...lines[0], tax: 0 }, lines[1]] })).rejects.toMatchObject(conflict)
  const competing = { ...accepted, operationId: randomUUID(), quoteId: b.operationId }
  const results = await Promise.allSettled([save(accepted), save(competing)])
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  const { procurement, bills, view } = await store.materialBook()
  expect(view.movements).toEqual([])
  expect(bills).toEqual([])
  expect(procurementStatus(indent, procurement, bills)).toBe('ordered')
  expect([a, b].map(row => procurementStatus(row, procurement, bills)).sort()).toEqual(['closed', 'ordered'])
  await expect(close(indent.operationId)).rejects.toMatchObject(conflict)
  const byIndent = await store.activity.read({ search: indentId })
  expect(byIndent.events.map(row => row.action)).toEqual(['Purchase order issued', 'Quotation recorded', 'Quotation recorded', 'Indent raised'])
}, 30_000)

test('closed documents, invalid dates, unknown suppliers and codes cannot lead to orders', async () => {
  const { save, raise, close } = await fixture()
  await expect(raise('2026-12-17')).rejects.toMatchObject(conflict)
  const input = { ...order, operationId: randomUUID() }
  await expect(save({ ...input, supplier: 'Ghost' })).rejects.toMatchObject(conflict)
  await expect(save({ ...input, lines: [{ ...lines[0], code: 'UNKNOWN' }] })).rejects.toMatchObject(invalid)
  const draft = { ...quote, operationId: randomUUID() }
  await expect(save({ ...draft, date: '2026-12-19' })).rejects.toMatchObject(conflict)
  const expired = await save({ ...draft, date: '2026-12-16', validUntil: '2026-12-17' })
  await expect(save({ ...input, quoteId: expired.operationId })).rejects.toMatchObject(conflict)
  const indentId = (await raise()).operationId
  const linked = await save({ ...quote, indentId, reference: 'Q/02', operationId: randomUUID() })
  await close(indentId)
  await expect(save({ ...input, quoteId: linked.operationId, indentId })).rejects.toMatchObject(conflict)
  await expect(save({ ...input, indentId })).rejects.toMatchObject(conflict)
  const direct = await save({ ...quote, reference: 'Q/03', operationId: randomUUID() })
  await close(direct.operationId)
  await expect(save({ ...input, quoteId: direct.operationId })).rejects.toMatchObject(conflict)
  await expect(close(direct.operationId)).rejects.toMatchObject(conflict)
  expect(await save({ ...input, indentId: (await raise()).operationId })).toMatchObject({ action: 'order' })
}, 30_000)
