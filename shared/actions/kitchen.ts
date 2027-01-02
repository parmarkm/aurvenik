import { register, route } from '../../modules/operations/index'
import { kitchenPrompt, mentionsKitchen } from '../kitchen/prompt'
import { definePack } from './contract'

const resolve = register('kitchen', kitchenPrompt, ({ action }) => {
  if (action === 'queue' || action === 'ticket') return route('dashboard', 'read')
  return route('dashboard', 'review', action === 'handoff' ? 'counter' : 'production')
})

export const kitchen = definePack({
  owner: 'kitchen', workspace: 'Dashboard',
  priority: [{ claim: mentionsKitchen, resolve }],
  routes: [],
  localOnly: [],
  local: [
    ['kitchen.queue', 'dashboard', 'shared', 'read', 'Show kitchen queue'],
    ['kitchen.ticket', 'dashboard', 'shared', 'read', 'Show kitchen ticket 12'],
    ['kitchen.start', 'dashboard', 'production', 'review', 'Start preparing kitchen ticket 12'],
    ['kitchen.ready', 'dashboard', 'production', 'review', 'Mark kitchen ticket 12 ready'],
    ['kitchen.handoff', 'dashboard', 'counter', 'review', 'Hand off kitchen ticket 12'],
  ],
})
