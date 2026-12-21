import { randomUUID } from 'node:crypto'
import { expect, test, vi } from 'vitest'
import { createCustomerOtp, type Delivery, type OtpTarget } from './index'

const target: OtpTarget = {
  actor: 'Test counter', session: randomUUID(), id: randomUUID(), phone: '+12025550129', revision: 1,
}
const start = Date.parse('2026-12-21T09:30:00Z')

function fixture() {
  let now = start
  const deliver = vi.fn<Delivery>(async () => {})
  const service = createCustomerOtp({ deliver, clock: () => new Date(now) })
  const advance = (ms: number) => { now += ms }
  const code = () => deliver.mock.calls[0][0].code
  return { ...service, advance, deliver, code }
}

function other(code: string) {
  return code === '000000' ? '000001' : '000000'
}

test('CUS-05 · simultaneous requests deliver once, expose only a handle, and bind approval retries', async () => {
  const { send, verify, deliver, advance, code } = fixture()
  const id = randomUUID()
  const [a, b] = await Promise.all([send(target, id), send(target, id)])
  expect(a).toEqual(b)
  expect(a).toEqual({ challengeId: expect.any(String), expiresAt: '2026-12-21T09:35:00.000Z' })
  expect(deliver).toHaveBeenCalledExactlyOnceWith({ phone: target.phone, code: expect.stringMatching(/^\d{6}$/), operationId: id })
  await expect(send({ ...target, actor: 'Another' }, id)).rejects.toMatchObject({ statusCode: 409 })
  expect(() => verify(target, a.challengeId, code(), id)).toThrow()
  const operation = randomUUID()
  const approved = verify(target, a.challengeId, code(), operation)
  expect(approved).toEqual({ verifiedAt: new Date(start).toISOString() })
  advance(5000)
  expect(verify(target, a.challengeId, code(), operation)).toEqual(approved)
  expect(() => verify(target, a.challengeId, other(code()), operation)).toThrow()
  expect(() => verify(target, a.challengeId, code(), randomUUID())).toThrow()
  expect(() => verify({ ...target, revision: 2 }, a.challengeId, code(), operation)).toThrow()
})

test('CUS-05 · expire at five minutes or on restart, without sharing proof between sessions or targets', async () => {
  const { send, verify, advance, code } = fixture()
  const { challengeId } = await send(target, randomUUID())
  for (const patch of [
    { actor: 'Other' }, { session: randomUUID() }, { id: randomUUID() }, { phone: '+12025550121' }, { revision: 2 },
  ]) {
    expect(() => verify({ ...target, ...patch }, challengeId, code(), randomUUID())).toThrow()
  }
  expect(() => fixture().verify(target, challengeId, code(), randomUUID())).toThrow()
  advance(300_000)
  expect(() => verify(target, challengeId, code(), randomUUID())).toThrow()
})

test('CUS-05 · stop after three mistakes and count identical failed retries only once', async () => {
  const { send, verify, code } = fixture()
  const request = randomUUID()
  const { challengeId } = await send(target, request)
  const first = randomUUID()
  const attempt = (op = randomUUID(), value = other(code())) => verify(target, challengeId, value, op)
  for (let i = 0; i < 5; i++) expect(() => attempt(first)).toThrow(/Incorrect/)
  expect(() => attempt(first, code())).toThrow(/expired/)
  expect(() => attempt()).toThrow(/Incorrect/)
  expect(() => attempt()).toThrow(/expired/)
  expect(() => attempt(randomUUID(), code())).toThrow(/expired/)
  await expect(send(target, request)).rejects.toMatchObject({ statusCode: 409 })
})

test('CUS-05 · phone cooldown survives account switches and the replacement invalidates the first code', async () => {
  const { send, verify, deliver, advance, code } = fixture()
  const { challengeId } = await send(target, randomUUID())
  advance(59_999)
  await expect(send({ ...target, actor: 'Other' }, randomUUID())).rejects.toMatchObject({ statusCode: 429 })
  advance(1)
  const next = await send(target, randomUUID())
  expect(next.challengeId).not.toBe(challengeId)
  expect(() => verify(target, challengeId, code(), randomUUID())).toThrow()
  expect(verify(target, next.challengeId, deliver.mock.calls[1][0].code, randomUUID())).toHaveProperty('verifiedAt')
})

test('CUS-05 · cap requests per staff member independently of the destination phone', async () => {
  const { send, deliver, advance } = fixture()
  for (let i = 0; i < 10; i++) await send({ ...target, phone: '+1202555010' + i }, randomUUID())
  await expect(send(target, randomUUID())).rejects.toMatchObject({ statusCode: 429 })
  expect(deliver).toHaveBeenCalledTimes(10)
  advance(300_000)
  await expect(send(target, randomUUID())).resolves.toHaveProperty('challengeId')
})

test('CUS-05 · expired in-flight delivery and rejected sends never authorize a code or leak the provider error', async () => {
  const { send, deliver, advance } = fixture()
  deliver.mockImplementationOnce(async () => { advance(300_000) })
  await expect(send(target, randomUUID())).rejects.toMatchObject({ statusCode: 409 })
  const requestId = randomUUID()
  deliver.mockImplementationOnce(async message => { throw new Error(JSON.stringify(message)) })
  for (let i = 0; i < 2; i++) {
    await expect(send(target, requestId)).rejects.toMatchObject({
      statusCode: 503, message: 'Code delivery unavailable. Continue without verification or try again later.',
    })
  }
  expect(deliver).toHaveBeenCalledTimes(2)
  await expect(createCustomerOtp().send(target, randomUUID())).rejects.toMatchObject({ statusCode: 503 })
  await expect(send({ ...target, session: '' }, requestId)).rejects.toMatchObject({ statusCode: 409 })
})
