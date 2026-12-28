import { register, route } from '../../modules/operations/index'
import { mentionsSandboxUpi, sandboxOwnerPrompt } from '../upiSandbox'
import { definePack } from './contract'

export const upiSandbox = definePack({
  owner: 'upiSandbox', workspace: 'Settings',
  routes: [register('upiSandbox.open', text => sandboxOwnerPrompt(text) ? true : undefined, () => route('general', 'review'))],
  localOnly: [mentionsSandboxUpi],
  local: [
    ['upiSandbox.open', 'general', 'admin', 'review', 'Open sandbox UPI simulator'],
  ],
})
