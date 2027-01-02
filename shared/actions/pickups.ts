import { register, route } from '../../modules/operations/index'
import { pickupMention, pickupPrompt } from '../preorders/requests'
import { definePack } from './contract'

// Both prompts open the pickup check. Only a person can confirm a handover.
function pickupAction(text: string) {
  const intent = pickupPrompt(text)
  return intent && 'handover' in intent ? { action: 'handover' as const } : intent
}

export const pickups = definePack({
  owner: 'pickups', workspace: 'Counter',
  routes: [register('pickups', pickupAction, ({ action }) =>
    route('sales', action === 'pickup' || action === 'recover' ? 'read' : 'review', 'shared'))],
  localOnly: [pickupMention],
  local: [
    ['pickups.book', 'sales', 'shared', 'review', 'Start a pickup booking for two loaves'],
    ['pickups.review', 'sales', 'shared', 'review', 'Review this pickup booking'],
    ['pickups.recover', 'sales', 'shared', 'read', 'Did my last pickup booking save?'],
    ['pickups.fulfil', 'sales', 'shared', 'review', 'Fulfil pickup B12'],
    ['pickups.cancel', 'sales', 'shared', 'review', 'Cancel pickup B12'],
    ['pickups.pickup', 'sales', 'shared', 'read', 'Can I hand over pre-order 12?'],
    ['pickups.handover', 'sales', 'shared', 'review', 'Record handover for pre-order B12'],
  ],
})
