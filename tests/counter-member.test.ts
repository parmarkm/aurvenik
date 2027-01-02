import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { practiceMembers } from '../server/practiceMembers'
import type { MemberRequest } from '../shared/membership'
import { kitchenClock, kitchenOrder, mapCounter, operator } from './hold-cancellation-fixture'
import { family, memberCounter, owner, primary, search, session, verify } from './member-fixture'

const changed = { status: 'unavailable', reason: 'changed' }
const match = { status: 'match', wallet: 'family', maskedCard: 'NUARK-•••92P' }

test('OB-03B-01/04 · same private answer for every input, isolated business state, retry and masked audit', async () => {
  const store = await memberCounter(practiceMembers)
  onTestFinished(store.close)
  await mapCounter(store)
  const read = () => Promise.all([
    store.today(), store.books.books(), store.inventory.read(), store.stock.read(), store.holds.list(),
  ])
  const before = await read()
  const query = (input: MemberRequest) => store.reviewCounterMember(input, owner, session)
  for (const lookup of [
    { method: 'qr', value: family.value }, { method: 'barcode', value: family.value },
    { method: 'mobile', value: '+1 (202) 555-0103' }, { method: 'id', value: 'nuarka7k92p' },
  ] as const) {
    const request = { ...search(), lookup }
    const matched = await query(request)
    expect(matched).toMatchObject(match)
    expect(JSON.stringify(matched)).not.toMatch(/A7K92P|P4M8CX|0103|0104|primaryCard/)
  }
  expect(await query({ ...search(), lookup: primary })).toMatchObject({ wallet: 'primary' })
  expect(await read()).toEqual(before)
  const { events } = await store.activity.read({ search: 'Member access' })
  expect(events).toHaveLength(5)
  for (const row of events) expect(row).toMatchObject({ actor: operator, details: 'find · DPDP-1', links: [] })
  expect(JSON.stringify(events)).not.toMatch(/A7K92P|92P|P4M8CX|0103|0104|reviewRef|family/)
}, 90000)

test('OB-03B-02/04 · confirmation binds session, basket and presenter, serializes races and ends once', async () => {
  const store = await memberCounter(practiceMembers)
  onTestFinished(store.close)
  await mapCounter(store)
  const read = (input: MemberRequest) => store.reviewCounterMember(input, owner, session)
  const request = search()
  const [first, second] = await Promise.all([read(request), read(request)])
  expect(first).toEqual(second)
  const confirm = verify(request, first)
  expect(await store.reviewCounterMember(confirm, owner, randomUUID())).toEqual(changed)
  expect(await read({ ...confirm, basket: kitchenOrder().basket })).toEqual(changed)
  expect(await read({ ...confirm, lookup: primary })).toEqual(changed)
  const [a, b, other] = await Promise.all([read(confirm), read(confirm), read({ ...request, lookup: primary })])
  expect(first).not.toHaveProperty('details')
  expect(a).toEqual({ ...first, status: 'verified',
    details: { displayName: 'Simran', preferences: ['Oat milk'], rateBps: 1750, checkout: true } })
  expect(b).toEqual(a)
  expect(other).toMatchObject({ reason: 'occupied' })
  const end = { action: 'end', reviewRef: confirm.reviewRef, basket: request.basket } as const
  expect(await store.reviewCounterMember(end, owner, randomUUID())).toEqual(changed)
  expect(await read(end)).toEqual({ status: 'ended' })
  expect(await read(end)).toEqual({ status: 'ended' })
  expect(await read(confirm)).toEqual(changed)
  expect(await read({ ...request, lookup: primary })).toMatchObject({ wallet: 'primary' })
}, 90000)

function replacement() {
  const data = { revision: 1, familyRevision: 1, now: kitchenClock(), offline: false, outlet: '' }
  const counter = memberCounter(scope => {
    if (data.offline) throw new Error('private reader details')
    data.outlet = scope.outletId
    return practiceMembers(scope).map(row => ({ ...row, revision: data.revision, familyRevision: data.familyRevision }))
  }, () => data.now)
  return { data, counter }
}

test('OB-03B-01/02 · scoped replacement reader detects changed family, member, outage and expiry', async () => {
  const { data, counter } = replacement()
  const store = await counter
  onTestFinished(store.close)
  const cafe = await mapCounter(store)
  const read = (input: MemberRequest) => store.reviewCounterMember(input, owner, session)
  const request = search()
  const start = async () => verify(request, await read(request))
  const card = await start()
  expect(data.outlet).toBe(cafe.id)
  data.familyRevision++
  expect(await read(card)).toEqual(changed)
  const updated = await start()
  data.revision++
  expect(await read(updated)).toEqual(changed)
  const fresh = await start()
  data.offline = true
  expect(await read(fresh)).toEqual({ status: 'unavailable', reason: 'offline' })
  data.offline = false
  data.now = new Date(data.now.getTime() + 300000)
  expect(await read(fresh)).toEqual(changed)
  expect(await read(await start())).toMatchObject({ status: 'verified' })
}, 90000)

test('OB-03B-03 · deny previous outlet, stale holds, wrong menu and changed saved baskets', async () => {
  const store = await memberCounter(practiceMembers)
  onTestFinished(store.close)
  const read = (basket: MemberRequest['basket']) => store.reviewCounterMember(search(basket), owner, session)
  const foreign = kitchenOrder('Old')
  await store.holds.hold(foreign.hold, operator)
  await mapCounter(store)
  await expect(read({ ...foreign.basket, holdRevision: 0 })).rejects.toMatchObject({ statusCode: 403 })
  const { hold, basket, amendment } = kitchenOrder()
  await store.holds.hold(hold, operator)
  const held = { ...basket, holdRevision: 0 }
  expect(await read(held)).toMatchObject(match)
  await store.holds.amend(amendment, operator)
  await expect(read(held)).rejects.toMatchObject({ statusCode: 409 })
  const draft = { ...kitchenOrder().basket, cartCommand: randomUUID() }
  await store.stock.reserve({ command: draft.cartCommand, orderId: draft.operationId, items: draft.items, service: draft.service }, operator)
  expect(await read(draft)).toMatchObject(match)
  await expect(read({ ...draft, menuRevision: 1 })).rejects.toMatchObject({ statusCode: 412 })
  for (const change of [{ cartCommand: randomUUID() }, { cartCommand: undefined }, { service: 'Takeaway' }] as const) {
    await expect(read({ ...draft, ...change })).rejects.toMatchObject({ statusCode: 409 })
  }
}, 90000)

test('OB-03B-04 · a restart loses all verification authority, retaining the redacted activity only', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ark-member-'))
  onTestFinished(() => rm(dir, { force: true, recursive: true }))
  const store = await memberCounter(practiceMembers, kitchenClock, dir)
  const request = search()
  const confirm = await (async () => {
    try {
      await mapCounter(store)
      const check = verify(request, await store.reviewCounterMember(request, owner, session))
      expect(await store.reviewCounterMember(check, owner, session)).toMatchObject({ status: 'verified' })
      return check
    } finally { await store.close() }
  })()
  const reopened = await memberCounter(practiceMembers, kitchenClock, dir)
  onTestFinished(reopened.close)
  expect(await reopened.reviewCounterMember(confirm, owner, session)).toEqual(changed)
  expect(await reopened.reviewCounterMember(request, owner, session)).toMatchObject(match)
  const { events } = await reopened.activity.read({ search: 'Member access' })
  expect(events).toHaveLength(4)
  expect(JSON.stringify(events)).not.toContain(confirm.reviewRef)
  expect((await reopened.today()).count).toBe(0)
}, 90000)
