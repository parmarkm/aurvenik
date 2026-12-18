import type { FastifyInstance } from 'fastify'
import { MaterialError } from '../shared/materials'
import { calendarInputSchema } from '../shared/planning/calendar'
import { staffActor } from './staff'
import type { planningCalendarStore } from './store/planningCalendar'

export function registerPlanningCalendar(app: FastifyInstance, store: ReturnType<typeof planningCalendarStore>) {
  app.get('/api/materials/calendar', () => store.read())
  app.put('/api/materials/calendar', { bodyLimit: 128 * 1024 }, async request => {
    const parsed = calendarInputSchema.safeParse(request.body)
    if (!parsed.success) throw new MaterialError(parsed.error.issues[0].message, 400)
    return store.save(parsed.data, staffActor(request))
  })
}
