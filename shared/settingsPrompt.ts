import { connectionPrompt } from './connectionPrompt'
import type { LogoSlot } from './branding'
import { settingsSchema, type Section, type Settings } from './settings'
import { privatePrompt } from './staffPrompt'

type Edit<K extends 'general' | 'receipt'> = {
  task: K
  action: keyof Settings[K]
  changes: Partial<Settings[K]>
}

export type SettingsProposal =
  | { task: Section; action: 'open'; panel?: 'pos' }
  | Edit<'general'> | Edit<'receipt'>
  | { task: 'branding'; action: 'removeLogo' | 'uploadLogo'; slot: LogoSlot }
  | { task: 'branding'; action: 'preview'; receipt: boolean }

function containsConnection(text: string) {
  return /\b(?:https?|ftp|file|localhost|www|api|url|token|authorization|key)\b|:\/\/|(?:\d{1,3}\.){3}\d{1,3}/iu.test(text)
    || /\b(?:sk|pk|ak|ghp)[-_]\S+|\b[\w-]+\.[a-z]{2,}\b|::|(?:^|\s)\/\/\S+/iu.test(text)
}

// Keep configuration, contact data and incomplete requests out of inference.
export function sensitiveSettingsPrompt(text: string) {
  return containsConnection(text) || /\b(?:phone|address|footer|business name|contact details?|logos?|(?:ai|pos|point of sale) settings|(?:enable|disable|configure|test) ai)\b/iu.test(text)
}

function navigation(text: string): SettingsProposal | undefined {
  if (/^(?:open|show|view) (?:the )?(?:pos|point of sale) settings[.!?]?$/iu.test(text)) {
    return { task: 'general', action: 'open', panel: 'pos' }
  }
  const target = /^(?:open|show|view) (?:the )?(?:(general|receipts?|branding|ai) )?settings[.!?]?$/iu.exec(text)
  if (target) {
    const name = target[1]?.toLowerCase()
    const task = name === 'ai' || name === 'branding' ? name : name?.startsWith('receipt') ? 'receipt' : 'general'
    return { task, action: 'open' }
  }
  if (connectionPrompt(text)) {
    return { task: 'ai', action: 'open' }
  }
}

type Detail = 'businessName' | 'address' | 'phone' | 'footer'

function detail(action: Detail, value: string): SettingsProposal | undefined {
  if (action === 'footer') {
    const parsed = settingsSchema.shape.receipt.shape.footer.safeParse(value)
    if (parsed.success) return { task: 'receipt', action, changes: { footer: parsed.data } }
    return
  }
  const parsed = settingsSchema.shape.general.shape[action].safeParse(value)
  if (parsed.success) return { task: 'general', action, changes: { [action]: parsed.data } }
}

function business(text: string) {
  const set = /^(?:set|change) (?:the )?(business name|(?:business )?address|(?:business )?phone(?: number)?|receipt footer) to (.+)$/iu.exec(text)
  const clear = /^(?:clear|remove) (?:the )?((?:business )?address|(?:business )?phone(?: number)?|receipt footer)[.!?]?$/iu.exec(text)
  const field = (set ?? clear)?.[1].toLowerCase()
  if (!field) return
  const value = set?.[2] ?? ''
  if (field.includes('footer')) return detail('footer', value)
  if (field.includes('phone')) return detail('phone', value)
  return detail(field.includes('address') ? 'address' : 'businessName', value)
}

function defaults(text: string): SettingsProposal | undefined {
  const service = /^(?:set|change) (?:the )?default (?:service|order type) to (takeaway|dine[ -]in)[.!?]?$/iu.exec(text)
  if (service) {
    const defaultService = service[1].toLowerCase() === 'takeaway' ? 'Takeaway' : 'Dine in'
    return { task: 'general', action: 'defaultService', changes: { defaultService } }
  }
  const show = /^(show|hide) (?:contact details on receipts?|receipt contact details)[.!?]?$/iu.exec(text)
  if (show) return { task: 'receipt', action: 'showContact', changes: { showContact: show[1].toLowerCase() === 'show' } }
}

function branding(text: string): SettingsProposal | undefined {
  const logo = /^(remove|upload|replace|choose) (?:the )?(primary|secondary) logo[.!?]?$/iu.exec(text)
  if (logo) return {
    task: 'branding', action: logo[1].toLowerCase() === 'remove' ? 'removeLogo' : 'uploadLogo',
    slot: logo[2].toLowerCase() === 'primary' ? 'primaryLogo' : 'secondaryLogo',
  }
  const preview = /^preview (?:the )?(thermal receipt|a4 invoice)[.!?]?$/iu.exec(text)
  if (preview) return { task: 'branding', action: 'preview', receipt: preview[1].toLowerCase() === 'thermal receipt' }
}

export function settingsPrompt(text: string): SettingsProposal | undefined {
  const request = text.trim().replace(/^please /iu, '')
  if (privatePrompt(request) || containsConnection(request)) return
  if (/[\r\n;]|\b(?:and|then) (?:save|set|change|enable|disable|clear|remove|print|add|delete|show|hide)\b/iu.test(request)) return
  return navigation(request) ?? business(request) ?? defaults(request) ?? branding(request)
}
