import { register, route } from '../../modules/operations/index'
import { advicePrompt, mentionsAdvice } from '../advice/prompt'
import { productionSchedulePrompt } from '../productionSchedule'
import { mentionsProductionReview, productionPrompt } from '../productionPrompt'
import { definePack } from './contract'

export const production = definePack({
  owner: 'production', workspace: 'Production',
  priority: [{
    claim: mentionsAdvice,
    resolve: register('productionAdvice', advicePrompt, () => route('batch', 'read', 'production')),
  }],
  routes: [
    register('schedule', productionSchedulePrompt, () => route('batch', 'review', 'production')),
    register('production', productionPrompt, ({ action }) =>
      action === 'label' ? route('batch', 'manual') : route('batch', 'review', 'production')),
  ],
  localOnly: [
    mentionsProductionReview,
    text => /\b(?:(?:start|update) batch|record\b.*\bunits?\b.*\bbatch)\b/i.test(text),
  ],
  local: [
    ['productionAdvice', 'batch', 'production', 'read', 'Show forecast accuracy for Cappuccino'],
    ['productionAdvice', 'batch', 'production', 'read', 'What should I bake today?'],
    ['productionAdvice', 'batch', 'production', 'read', 'Show production advice for Butter Croissant'],
    ['productionAdvice', 'batch', 'production', 'read', 'Show production advice for Butter Croissant with a sales target of 14'],
    ['production.stage', 'batch', 'production', 'review', 'Set batch #1 stage to proofing'],
    ['production.output', 'batch', 'production', 'review', 'Record 8 units completed for batch #1, expiry +3 days'],
    ['schedule', 'batch', 'production', 'review', 'Start batch #1 for 8 units, ready {tomorrow} 16:30 IST'],
    ['production.label', 'batch', 'shared', 'manual', 'Print batch label #1', 'Transfers'],
    ['schedule', 'batch', 'production', 'review',
      'Start batch 1 for 6 units ready {tomorrow} 08:00 IST, stage Baking because Delivery expected'],
    ['schedule', 'batch', 'production', 'review', 'Update batch 1 ready {tomorrow} 08:00 IST'],
    ['production.output', 'batch', 'production', 'review', 'Record 6 units produced for batch 1 expiry +3 days because Delivery expected'],
  ],
  model: [
    ['batch', 'batch', 'production', 'review', 'Plan 10 tart packets, mfg today, exp +7 days'],
    ['batch', 'batch', 'shared', 'read', 'Show batch plan #1'],
    ['batch', 'batch', 'shared', 'manual', 'Print batch plan #1'],
  ],
})
