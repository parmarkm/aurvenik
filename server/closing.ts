import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { ClosingError, closingInputSchema, closingSettingsSchema } from '../shared/closing'
import { shortageDecisionSchema } from '../shared/shortages'
import type { shortageStore } from './store/shortages'
import { hasStaffPermission } from '../shared/staff'
import type { StaffSource } from './directory'
import { staffActor, staffRole } from './staff'
import type { closingStore } from './store/closing'

const query = z.strictObject({ period: z.enum(['current', 'previous']).default('current'), day: z.iso.date().optional() })
const signature = z.strictObject({ day: z.iso.date(), id: z.uuid() })

type Store = ReturnType<typeof closingStore>

function registerReview(app: FastifyInstance, store: Store, staff: StaffSource) {
  async function signers() {
    const { accounts } = await staff.read()
    return accounts.filter(account => account.active && hasStaffPermission(account.role, 'counter')).map(account => account.username)
  }
  app.get('/api/closing', async request => {
    const accounts = await signers()
    const input = query.safeParse(request.query)
    if (!input.success) throw new ClosingError('Choose the current or previous trading day.', 400)
    if (input.data.day) return { ...await store.review(input.data.day), accounts }
    return { ...await store.view(input.data.period === 'previous'), accounts }
  })
  app.put('/api/closing/settings', async request => {
    const input = closingSettingsSchema.safeParse(request.body)
    if (!input.success) throw new ClosingError('Enter a valid cutoff and second signer.', 400)
    if (input.data.secondSigner && !(await signers()).includes(input.data.secondSigner)) {
      throw new ClosingError('Choose an active counter or admin account.', 400)
    }
    return store.saveSettings(input.data)
  })
}

function registerShortageReview(app: FastifyInstance, store: ReturnType<typeof shortageStore>) {
  app.get('/api/closing/shortages', () => store.list())
  app.put('/api/closing/shortages', async request => {
    if (staffRole(request) !== 'admin') throw new ClosingError('Sign in as an administrator to review shortages.', 403)
    const input = shortageDecisionSchema.safeParse(request.body)
    if (!input.success) throw new ClosingError('Select a shortage, a decision and a review reason.', 400)
    return store.decide(input.data, staffActor(request))
  })
}

export function registerClosing(app: FastifyInstance, store: Store, staff: StaffSource, shortages?: ReturnType<typeof shortageStore>) {
  if (shortages) registerShortageReview(app, shortages)
  registerReview(app, store, staff)
  app.put('/api/closing/submit', { bodyLimit: 512 * 1024 }, async request => {
    const input = closingInputSchema.safeParse(request.body)
    if (!input.success) throw new ClosingError('Check the count and cash fields.', 400)
    return store.submit(input.data, staffActor(request))
  })
  app.put('/api/closing/sign', async request => {
    const input = signature.safeParse(request.body)
    if (!input.success) throw new ClosingError('Reload and review the submitted close before signing.', 400)
    return store.sign(input.data.day, staffActor(request), input.data.id)
  })
}
