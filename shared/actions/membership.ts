import { register, route } from '../../modules/operations/index'
import { memberDiscountPrompt, memberPrompt, mentionsMember } from '../memberPrompt'
import { definePack } from './contract'

export const membership = definePack({
  owner: 'membership', workspace: 'Counter',
  priority: [
    { resolve: register('counter.member.discount', memberDiscountPrompt, () => route('order', 'read')) },
    { claim: mentionsMember, resolve: register('counter.member', memberPrompt, () => route('order', 'read')) },
  ],
  routes: [],
  localOnly: [],
  local: [
    ['counter.member', 'order', 'counter', 'read', 'Find a member for this order.'],
    ['counter.member', 'order', 'counter', 'read', 'Verify membership for this order.'],
    ['counter.member.discount', 'order', 'counter', 'read', 'Show this order’s member discount.'],
  ],
})
