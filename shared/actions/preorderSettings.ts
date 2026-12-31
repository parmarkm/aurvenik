import { register, route } from '../../modules/operations/index'
import { policyMention, policyPrompt } from '../preorders/prompt'
import { definePack } from './contract'

export const preorderSettings = definePack({
  owner: 'preorderSettings', workspace: 'Settings',
  routes: [register('preorderSettings', policyPrompt, ({ action }) => route('general', action === 'open' ? 'read' : 'review'))],
  localOnly: [policyMention],
  local: [
    ['preorderSettings.open', 'general', 'admin', 'read', 'Show pre-order settings for my outlet'],
    ['preorderSettings.field', 'general', 'admin', 'review', 'Make postal PIN optional for pickup bookings'],
    ['preorderSettings.grant', 'general', 'admin', 'review', 'Prepare a change to allow Barista final billing at this outlet'],
  ],
})
