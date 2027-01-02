import { randomUUID } from 'node:crypto'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { billingClock, billingOwner } from '../../../tests/billingFixture'
import { configure, pickupFixture } from '../../../tests/pickupFixture'
import { cashier } from '../../../tests/posSetup'
import { withSessionCheck } from '../../operator'
import { openStore } from '../index'

type Team = Awaited<ReturnType<typeof pickupFixture>>
const conflict = { statusCode: 409 }

async function bread({ book, draftPickup, prepare, service }: Team) {
  const { reference } = await service.save(await prepare(await book()), cashier)
  const completion = { address: 'Practice Lane', pin: '411001', consent: 'DPDP-1' as const }
  await service.save(await prepare(await draftPickup({ kind: 'fulfil', reference, completion })), cashier)
  const check = { kind: 'pickup' as const, reference }
  const row = await service.lookup(check, cashier)
  expect(row.items).toEqual([{ name: 'Sourdough Loaf', quantity: 2 }])
  expect(row.handover).toBe(true)
  return { check, input: { id: randomUUID(), reference, proof: row.handoverProof!, confirmed: true as const } }
}

test('OB-02E E3 · exact retries converge, competing claims conflict, a second booking remains independent', async () => {
  const team = await pickupFixture()
  const { store, service } = team
  const first = await bread(team)
  const second = await bread(team)
  const submit = () => service.handover!(first.input, cashier)
  const [result, retry] = await Promise.all([submit(), submit()])
  expect(result).toEqual(retry)
  await expect(service.handover!({ ...first.input, proof: 'b'.repeat(64) }, cashier)).rejects.toMatchObject(conflict)
  await expect(service.handover!({ ...second.input, id: first.input.id }, cashier)).rejects.toMatchObject(conflict)
  await expect(service.handover!(first.input, billingOwner)).rejects.toMatchObject(conflict)
  const other = await service.lookup(second.check, billingOwner)
  const race = await Promise.allSettled([
    service.handover!(second.input, cashier),
    service.handover!({ ...second.input, id: randomUUID(), proof: other.handoverProof! }, billingOwner),
  ])
  expect(race.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected'])
  expect(race.find(r => r.status === 'rejected')?.reason).toMatchObject(conflict)
  const recorded = await service.lookup(second.check, cashier)
  expect(recorded).toEqual(await service.lookup(second.check, billingOwner))
  expect(recorded).toMatchObject({ handover: false, handedOverAt: expect.any(String) })
  expect((await store.activity.read({ search: 'Pre-order handover' })).events).toHaveLength(2)
  expect((await store.stock.read()).bread.outlet).toBe(8)
})

test('OB-02E E3 · session loss at the final check rolls back both collection and activity', async () => {
  const team = await pickupFixture()
  const { store, service } = team
  const { input, check } = await bread(team)
  let checks = 0
  const pending = new Promise((resolve, reject) => {
    withSessionCheck(() => ++checks < 3, () => { service.handover!(input, cashier).then(resolve, reject) })
  })
  await expect(pending).rejects.toMatchObject({ statusCode: 403 })
  expect(checks).toBe(3)
  expect((await store.activity.read({ search: input.id })).events).toEqual([])
  expect(await service.lookup(check, cashier)).toMatchObject({ handover: true, handoverProof: input.proof })
  expect(await service.handover!(input, cashier)).toMatchObject({ handover: false, handedOverAt: expect.any(String) })
  await configure(store, p => { p.assigned = [] })
  await expect(service.handover!(input, cashier)).rejects.toMatchObject({ statusCode: 403 })
  await expect(service.lookup(check, cashier)).rejects.toMatchObject({ statusCode: 403 })
})

async function loseReply(source: string) {
  const team = await pickupFixture(['book', 'fulfil', 'pickup'], source)
  try {
    const { input, check } = await bread(team)
    const { sales } = await team.store.today()
    await team.service.handover!(input, cashier)
    return { input, check, sales }
  } finally { await team.store.close() }
}

test('OB-02E E3 · a closed copy recovers the recorded time and receipt after a lost reply', async () => {
  const root = await mkdtemp(join(tmpdir(), 'aurvenik-handover-'))
  onTestFinished(() => rm(root, { recursive: true, force: true }))
  const source = join(root, 'source'), restored = join(root, 'restored')
  const { input, check, sales } = await loseReply(source)
  await cp(source, restored, { recursive: true })
  const later = () => new Date(billingClock().getTime() + 60_000)
  const store = await openStore(restored, later, true)
  try {
    const status = await store.pickups.lookup(check, cashier)
    expect(status).toMatchObject({ handover: false, receipt: sales[0].number, handedOverAt: billingClock().toISOString() })
    expect(await store.pickups.handover!(input, cashier)).toEqual(status)
    await expect(store.pickups.handover!({ ...input, id: randomUUID() }, cashier)).rejects.toMatchObject(conflict)
    expect((await store.today()).sales).toEqual(sales)
    expect((await store.activity.read({ search: input.id })).events).toHaveLength(1)
  } finally { await store.close() }
}, 60_000)
