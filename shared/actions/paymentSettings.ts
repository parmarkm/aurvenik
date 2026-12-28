import { register, route } from '../../modules/operations/index'
import { paymentSettingsPrompt, mentionsPaymentSettings } from '../paymentSettings/prompt'
import { definePack } from './contract'

export const paymentSettings = definePack({
  owner: 'paymentSettings', workspace: 'Settings',
  routes: [register('paymentSettings', paymentSettingsPrompt, ({ action }) => route('general', action === 'open' ? 'read' : 'review'))],
  localOnly: [mentionsPaymentSettings],
  local: [
    ['paymentSettings.open', 'general', 'admin', 'read', 'Open payment settings'],
    ['paymentSettings.drafts', 'general', 'admin', 'review', 'Enable demand drafts'],
    ['paymentSettings.test', 'general', 'admin', 'review', 'Test simulated payment gateway'],
  ],
})
