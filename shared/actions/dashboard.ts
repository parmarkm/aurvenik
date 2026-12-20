import { register, route } from '../../modules/operations/index'
import { dashboardPrompt } from '../dashboard'
import { intelligencePrompt, mentionsIntelligence } from '../intelligence/prompt'
import { definePack } from './contract'

export const dashboard = definePack({
  owner: 'dashboard', workspace: 'Dashboard',
  priority: [{
    claim: mentionsIntelligence,
    resolve: register('intelligence', intelligencePrompt, () => route('dashboard', 'read', 'production')),
  }],
  routes: [register('dashboard', dashboardPrompt, () => route('dashboard', 'read'))],
  localOnly: [],
  local: [
    ['intelligence', 'dashboard', 'production', 'read', 'Show background intelligence'],
    ['dashboard', 'dashboard', 'shared', 'read', 'Show dashboard'],
    ['dashboard', 'dashboard', 'shared', 'read', 'Show stock in transit'],
    ['dashboard', 'dashboard', 'shared', 'read', 'Show requests for bread'],
    ['dashboard', 'dashboard', 'shared', 'read', 'Show expiry alerts'],
    ['dashboard', 'dashboard', 'shared', 'read', 'Show production status'],
  ],
})
