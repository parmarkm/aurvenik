import { register, route } from '../../modules/operations/index'
import { memberPrompt, mentionsMember } from '../memberPrompt'
import { definePack } from './contract'

export const membership = definePack({
  owner: 'membership', workspace: 'Counter',
  priority: [{ claim: mentionsMember, resolve: register('counter.member', memberPrompt, () => route('order', 'read')) }],
  routes: [],
  localOnly: [],
  local: [
    ['counter.member', 'order', 'counter', 'read', 'Find a member for this order.'],
    ['counter.member', 'order', 'counter', 'read', 'Verify membership for this order.'],
  ],
})
