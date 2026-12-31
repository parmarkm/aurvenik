import { register, route } from '../../modules/operations/index'
import { mentionsPricing, totalPrompt } from '../pricingPrompt'
import { definePack } from './contract'

// Only exact basket reads resolve before the broader GST registration guard.
export const pricing = definePack({
  owner: 'pricing', workspace: 'Counter',
  priority: [{ resolve: register('counter.total', totalPrompt, () => route('order', 'read')) }],
  routes: [],
  localOnly: [mentionsPricing],
  local: [
    ['counter.total', 'order', 'counter', 'read', 'Explain this bill.'],
    ['counter.total', 'order', 'counter', 'read', 'Show the GST breakdown.'],
  ],
})
