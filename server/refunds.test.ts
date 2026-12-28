import { randomUUID } from 'node:crypto'
import Fastify from 'fastify'
import { expect, onTestFinished, test, vi } from 'vitest'
import { registerRefunds } from './refunds'
import type { RefundService } from './ports/refunds'
import { protectRequests } from './http'
import { remember } from './staffIdentity'
import type { StaffRole } from '../shared/staff'

const path = '/api/preorder-refunds'

test.each([
  ['admin', 200, 200, 200],
  ['executive-chef', 200, 200, 403],
  ['cashier', 200, 403, 200],
  ['chef', 403, 403, 403],
  [undefined, 403, 403, 403],
] satisfies [StaffRole | undefined, number, number, number][])(
  'PAY-04A–D · registered refund routes enforce scope even with a substitute service for %s',
  async (role, list, approve, record) => {
    const app = Fastify()
    onTestFinished(() => app.close())
    const read = vi.fn<RefundService['read']>().mockResolvedValue([])
    const save = vi.fn<RefundService['save']>().mockImplementation(async input => (
      { ...input, amount: 20000, at: '2026-12-22T09:30:00Z', actor: 'operator', method: 'cash', revision: 12, booking: randomUUID() }
    ))
    protectRequests(app)
    if (role) app.addHook('onRequest', async req => remember(req, { username: 'operator', role }))
    registerRefunds(app, { read, save })
    const receipt = randomUUID()
    const response = await app.inject(path)
    expect(response.statusCode).toBe(list)
    const approved = await app.inject({ method: 'PUT', url: path + '/approve', payload: {
      id: randomUUID(), receipt, action: 'approve', method: 'cash', reason: 'Practice cancellation',
    } })
    expect(approved.statusCode).toBe(approve)
    const paid = await app.inject({ method: 'PUT', url: path + '/record', payload: {
      id: randomUUID(), receipt, action: 'record', approval: randomUUID(),
    } })
    expect(paid.statusCode).toBe(record)
    expect(read).toHaveBeenCalledTimes(list === 200 ? 1 : 0)
    expect(save).toHaveBeenCalledTimes([approve, record].filter(status => status === 200).length)
  },
)
