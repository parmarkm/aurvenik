import { register, route } from '../../modules/operations/index'
import { settingsPrompt, sensitiveSettingsPrompt } from '../settingsPrompt'
import { definePack } from './contract'

export const settings = definePack({
  owner: 'settings', workspace: 'Settings',
  routes: [
    register('settings', settingsPrompt, ({ task, action }) => {
      if (action === 'uploadLogo' || task === 'ai') return route(task, 'manual')
      return route(task, action === 'open' || action === 'preview' ? 'read' : 'review')
    }),
  ],
  localOnly: [sensitiveSettingsPrompt],
  local: [
    ['settings.open', 'ai', 'admin', 'manual', 'Open AI settings'],
    ['settings.businessName', 'general', 'admin', 'review', 'Set business name to Nu’Ark'],
    ['settings.address', 'general', 'admin', 'review', 'Set business address to 3 Main Road'],
    ['settings.defaultService', 'general', 'admin', 'review', 'Set default order type to Takeaway'],
    ['settings.footer', 'receipt', 'admin', 'review', 'Set receipt footer to Thank you'],
    ['settings.showContact', 'receipt', 'admin', 'review', 'Hide contact details on receipts'],
    ['settings.preview', 'branding', 'admin', 'read', 'Preview A4 invoice'],
    ['settings.uploadLogo', 'branding', 'admin', 'manual', 'Upload secondary logo'],
    ['settings.removeLogo', 'branding', 'admin', 'review', 'Remove primary logo'],
    ['settings.open', 'general', 'admin', 'read', 'Open general settings'],
    ['settings.open', 'general', 'admin', 'read', 'Open POS settings'],
    ['settings.open', 'receipt', 'admin', 'read', 'Open receipt settings'],
    ['settings.open', 'branding', 'admin', 'read', 'Open branding settings'],
    ['settings.phone', 'general', 'admin', 'review', 'Set business phone to 123456'],
    ['settings.preview', 'branding', 'admin', 'read', 'Preview thermal receipt'],
    ['settings.open', 'ai', 'admin', 'manual', 'Disable AI'],
    ['settings.open', 'ai', 'admin', 'manual', 'Test AI connection'],
    ['settings.open', 'ai', 'admin', 'manual', 'Test AI model'],
    ['settings.open', 'ai', 'admin', 'manual', 'Test AI workflows'],
  ],
  model: [
    ['branding', 'branding', 'admin', 'review', 'Use the NuArk preset'],
    ['branding', 'branding', 'admin', 'review', 'Preview the stationery invoice template'],
    ['branding', 'branding', 'admin', 'review', 'Set print font to DM Sans'],
    ['branding', 'branding', 'admin', 'review', 'Set invoice accent to #A7B89A'],
  ],
})
