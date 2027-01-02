import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { arkLookup } from '../server/arkLookup'
import { practiceEntitlements, practiceMembers } from '../server/practiceMembers'
import { openStore } from '../server/store'
import { memberRequest } from '../shared/membership'
import { kitchenClock, kitchenOrder, mapCounter } from './hold-cancellation-fixture'
import { family, owner, primary, search, session, verify } from './member-fixture'
import { reviewed, stockCoffee } from './cleared-sale'

const key = randomBytes(32).toString('base64url')
const profile = {
  version: 1, status: 'match', displayName: 'Asha', preferences: [] as [], wallet: 'family' as const,
  maskedCard: 'NUARK-•••92P', revision: randomBytes(32).toString('base64url'), profileBps: 1150, checkout: false as const,
}

test('D5 · signed POST pins host, body, lifetime and unique nonce, no browser session or redirect', async () => {
  const inputs = new Set<string>()
  const reader = arkLookup(key, async (url, config) => {
    expect(url).toBe('https://nuark.in/api/membership/counter/lookup')
    expect(config).toMatchObject({ credentials: 'omit', redirect: 'error', cache: 'no-store', method: 'POST' })
    const headers = new Headers(config?.headers)
    const body = String(config?.body)
    expect(JSON.parse(body)).toEqual({ ...family, version: 1, consent: true, adult: true })
    const digest = 'sha-256=:' + createHash('sha256').update(body).digest('base64') + ':'
    expect(headers.get('content-digest')).toBe(digest)
    const input = headers.get('signature-input')!
    const params = input.match(/created=(\d+);expires=(\d+);nonce="([\w-]{22})";keyid="counter-01";alg="hmac-sha256"$/)!
    expect(Number(params[2]) - Number(params[1])).toBe(60)
    inputs.add(params[3])
    const base = ['"@method": POST', '"@authority": nuark.in', '"@target-uri": ' + url,
      '"content-type": application/json', '"content-digest": ' + digest, '"@signature-params": ' + input.slice(4)].join('\n')
    const signature = createHmac('sha256', Buffer.from(key, 'base64url')).update(base).digest('base64')
    expect(headers.get('signature')).toBe('sig=:' + signature + ':')
    return Response.json(profile)
  })
  expect(await reader(family)).toEqual(profile)
  await reader(family)
  expect(inputs.size).toBe(2)
  expect(() => arkLookup('')).toThrow()
  for (const invalid of [{ checkout: true }, { unrequested: 'data' }, { profileBps: 1750 }]) {
    await expect(arkLookup(key, async () => Response.json({ ...profile, ...invalid }))(family)).rejects.toThrow()
  }
  const legacy = { ...search(), lookup: { ...family, value: 'NUARK-1AB3C4D5E6F089AB' } }
  expect(memberRequest.safeParse(legacy).success).toBe(true)
  expect(memberRequest.safeParse({ ...legacy, lookup: { ...family, value: 'NUARK-1AB3C4D5E6F089AX' } }).success).toBe(false)
})

test('D5 · check twice, reject altered household and foreign session, never price a remote match or fall back to samples', async () => {
  let current = profile
  let offline = false
  const store = await openStore(undefined, kitchenClock, false, undefined, true, undefined,
    practiceMembers, practiceEntitlements, async () => {
      if (offline) throw new Error(family.value)
      return current
    })
  onTestFinished(store.close)
  await mapCounter(store)
  await stockCoffee(store)
  const { basket } = kitchenOrder()
  const request = search({ ...basket, items: [] })
  const read = store.reviewCounterMember
  const match = await read(request, owner, session)
  expect(match).not.toHaveProperty('details')
  const confirm = verify(request, match)
  current = { ...profile, revision: randomBytes(32).toString('base64url') }
  expect(await read(confirm, owner, session)).toEqual({ status: 'unavailable', reason: 'changed' })
  current = profile
  expect(await read(confirm, owner, randomUUID())).toEqual({ status: 'unavailable', reason: 'changed' })
  const result = await read(confirm, owner, session)
  expect(result).toMatchObject({ status: 'verified', details: {
    displayName: 'Asha', preferences: [], rateBps: 1150, checkout: false,
  } })
  expect(JSON.stringify(result)).not.toMatch(/\bA7K92P|revision|primaryCard/)
  await expect(store.reviewMemberDiscount({ basket, reviewRef: confirm.reviewRef }, owner, session)).rejects.toThrow()
  expect(await read({ ...request, lookup: primary }, owner, session)).toEqual({ status: 'unavailable', reason: 'occupied' })
  expect(await read(request, owner, randomUUID())).toEqual({ status: 'unavailable', reason: 'changed' })
  const edited = search(basket)
  const revised = verify(edited, await read(edited, owner, session))
  expect(revised.reviewRef).not.toBe(confirm.reviewRef)
  expect(await read(revised, owner, session)).toMatchObject({ status: 'verified' })
  expect(await read(confirm, owner, session)).toEqual({ status: 'unavailable', reason: 'changed' })
  offline = true
  expect(await read(search(), owner, session)).toEqual({ status: 'unavailable', reason: 'offline' })
  const walkIn = await reviewed(store, kitchenOrder().basket, owner.username)
  expect((await store.checkout(walkIn, owner.username)).total).toBe(24000)
}, 90000)
