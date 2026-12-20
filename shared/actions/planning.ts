import { register, route } from '../../modules/operations/index'
import { alertPrompt, mentionsAlert } from '../planning/prompt'
import { definePack } from './contract'

export const planning = definePack({
  owner: 'planning', workspace: 'Inventory management',
  routes: [
    register('alerts', alertPrompt, intent =>
      route('inventory', intent.period || intent.indent ? 'review' : 'read', intent.period ? 'reviewStock' : 'production')),
  ],
  localOnly: [mentionsAlert, text => /\b(?:add|change|remove) (?:festival|season)\b/i.test(text)],
  local: [
    ['alerts', 'inventory', 'production', 'read', 'Show stock alerts'],
    ['alerts', 'inventory', 'production', 'read', 'What will run out?'],
    ['alerts', 'inventory', 'production', 'read', 'What should I order today?'],
    ['alerts', 'inventory', 'production', 'read', 'Show forecast for Wheat flour'],
    ['alerts', 'inventory', 'production', 'read', 'Show expiring materials'],
    ['alerts', 'inventory', 'production', 'read', 'Show expensive materials'],
    ['alerts', 'inventory', 'production', 'read', 'Show suppliers with credit'],
    ['alerts', 'inventory', 'production', 'read', 'Show festival risks'],
    ['alerts', 'inventory', 'production', 'read', 'Open festival calendar'],
    ['alerts', 'inventory', 'production', 'review', 'Create indent from forecast'],
    ['alerts', 'inventory', 'reviewStock', 'review', 'Add festival Diwali from 2026-11-08 to 2026-11-12'],
    ['alerts', 'inventory', 'reviewStock', 'review', 'Change season Monsoon starting 2026-06-01 to 2026-06-03 through 2026-09-01'],
    ['alerts', 'inventory', 'reviewStock', 'review', 'Remove festival Diwali starting 2026-11-08'],
    ['alerts', 'inventory', 'production', 'review', 'Create indent from forecast for 2026-12-21'],
  ],
})
