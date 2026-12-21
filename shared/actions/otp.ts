import { register, route } from '../../modules/operations/index'
import { mentionsOtpConfiguration, otpPrompt } from '../otpPrompt'
import { definePack } from './contract'

export const otp = definePack({
  owner: 'otp', workspace: 'Settings',
  priority: [{
    claim: mentionsOtpConfiguration,
    resolve: register('otp', otpPrompt, ({ action }) => {
      if (action === 'open') return route('general', 'read')
      return route('general', action === 'configure' ? 'manual' : 'review')
    }),
  }],
  routes: [],
  localOnly: [],
  local: [
    ['otp.open', 'general', 'admin', 'read', 'Open OTP settings'],
    ['otp.enable', 'general', 'admin', 'review', 'Enable customer OTP'],
    ['otp.configure', 'general', 'admin', 'manual', 'Configure OTP gateway'],
    ['otp.disable', 'general', 'admin', 'review', 'Disable customer OTP'],
  ],
})
