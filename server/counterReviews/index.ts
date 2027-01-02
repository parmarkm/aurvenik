import type { FastifyInstance } from 'fastify'
import { registerCounterTotal } from '../counterTotal'
import type { Installed } from '../ports'
import { registerReadiness } from '../readiness'
export { privateSession } from './member'
import { registerCounterMember } from './member'

// Install the separate, non-payment operations for the current basket.
export function registerCounterReviews(app: FastifyInstance, store: Installed) {
  registerReadiness(app, store)
  registerCounterTotal(app, store)
  registerCounterMember(app, store)
}
