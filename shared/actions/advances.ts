import { register, route } from '../../modules/operations/index'
import { advancePrompt, mentionsAdvance } from '../advances'
import { definePack } from './contract'

export const advances = definePack({
  owner: 'advances', workspace: 'Counter',
  routes: [register('advances', advancePrompt, ({ action }) => route('sales', action === 'list' ? 'read' : 'review', 'counter'))],
  localOnly: [mentionsAdvance],
  local: [
    ['advances.list', 'sales', 'counter', 'read', 'Show pre-order advances'],
    ['advances.receive', 'sales', 'counter', 'review', 'Record a ₹200 advance for pre-order 12'],
  ],
})
