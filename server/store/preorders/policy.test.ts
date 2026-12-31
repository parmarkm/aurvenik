import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, test, onTestFinished } from 'vitest'
import { actions, effective, initialPolicy, type PolicyView } from '../../../shared/preorders'
import { staffRoles } from '../../../shared/staff'
import { billingClock, billingOwner as owner } from '../../../tests/billingFixture'
import { practice, cashier } from '../../../tests/posSetup'
import { buildSignedInApp } from '../../../tests/fixture-app'
import { openStore } from '../index'

function draft(view: PolicyView) {
  const { companyId, outletId, directoryRevision, revision, policy } = structuredClone(view)
  return { companyId, outletId, directoryRevision, revision, policy, id: randomUUID(), reason: 'Trial shift' }
}

test('OB-02D-02 · every role grant also requires matching outlet assignment', () => {
  for (const role of staffRoles) {
    const user = { role, username: 'actor' }
    const policy = initialPolicy([])
    for (const key of actions) {
      policy.assigned = []
      policy.grants[role] = [key]
      if (role !== 'admin') expect(effective(policy, user)).toEqual([])
      policy.assigned = [user]
      expect(effective(policy, user)).toEqual([key])
      policy.grants[role] = []
      expect(effective(policy, user)).toEqual([])
    }
  }
})

test('OB-02D-02/03/05 · private policy review, retries, races, no-op and restoration', async () => {
  const { store } = await practice()
  const p = store.preorderSettings
  const first = await p.read(owner)
  expect(await p.access(cashier)).toBeNull()
  await expect(p.read(cashier)).rejects.toMatchObject({ statusCode: 403 })
  await expect(p.read({ ...cashier, role: 'admin' })).rejects.toMatchObject({ statusCode: 403 })
  const next = draft(first)
  next.policy.grants.cashier = ['book']
  const review = await p.review(next, owner)
  expect(review.changes).toContain('Barista · Allow Book pickup')
  const save = { ...next, proof: review.proof }
  await expect(p.save(save, cashier)).rejects.toMatchObject({ statusCode: 403 })
  await expect(p.save({ ...save, reason: 'Changed' }, owner)).rejects.toMatchObject({ statusCode: 409 })
  await expect(p.review({ ...next, outletId: randomUUID() }, owner)).rejects.toMatchObject({ statusCode: 409 })
  const extraField = { ...next, policy: { ...next.policy, unknown: true } }
  await expect(p.review(extraField, owner)).rejects.toMatchObject({ statusCode: 400 })
  const [one, two] = await Promise.all([p.save(save, owner), p.save(save, owner)])
  expect(one).toEqual(two)
  expect(one.history).toHaveLength(1)
  expect(await p.access(cashier)).toMatchObject({ actions: ['book'] })
  await expect(p.save({ ...save, reason: 'Changed' }, owner)).rejects.toMatchObject({ statusCode: 409 })
  const same = draft(one)
  expect((await p.save({ ...same, proof: (await p.review(same, owner)).proof }, owner)).revision).toBe(1)
  const rivals = await Promise.all([draft(one), draft(one)].map(async row => {
    row.policy.assigned = []
    return { ...row, proof: (await p.review(row, owner)).proof }
  }))
  const results = await Promise.allSettled(rivals.map(row => p.save(row, owner)))
  expect(results.map(row => row.status).sort()).toEqual(['fulfilled', 'rejected'])
  expect((await p.access(cashier))?.actions).toEqual([])
  for (const address of [true, false]) for (const pin of [true, false]) {
    const input = draft(await p.read(owner))
    input.policy = { ...first.policy, address, pin }
    await p.save({ ...input, proof: (await p.review(input, owner)).proof }, owner)
    expect(await p.access(cashier)).toMatchObject({ address, pin })
  }
  expect((await p.read(owner)).history[0]).toMatchObject({ actor: owner.username, reason: next.reason })
})

test('OB-02D-08 · a closed practice store reopens at the original policy revision', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-policy-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const { store } = await practice(dir)
  const p = store.preorderSettings
  const input = draft(await p.read(owner))
  input.policy.pin = false
  try {
    await p.save({ ...input, proof: (await p.review(input, owner)).proof }, owner)
  } finally { await store.close() }
  const restored = await openStore(dir, billingClock)
  try {
    expect(await restored.preorderSettings.access(cashier)).toMatchObject({ revision: 1, pin: false })
  } finally { await restored.close() }
})

test('OB-02D-08 · settings route uses an injected implementation', async () => {
  const { store } = await practice()
  const sample = await store.preorderSettings.read(owner)
  const app = buildSignedInApp({ ...store, preorderSettings: { ...store.preorderSettings,
    read: async () => ({ ...sample, outlet: 'Replacement outlet' }) } })
  onTestFinished(() => app.close())
  expect((await app.inject('/api/settings/preorders')).json().outlet).toBe('Replacement outlet')
})
