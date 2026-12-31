import { staffRoleLabels, staffRoles } from '../staff'
import { actionLabels, actions } from './index'

export function policyPrompt(text: string) {
  const value = text.trim().toLowerCase().replace(/pre order|pre-order/g, 'preorder').replace(/[.?!]$/, '')
  if (/^(?:open|show|review) preorder (?:settings|permissions)(?: for my outlet)?$/.test(value)) {
    return { action: 'open' as const }
  }
  const field = /^make (postal pin|billing address) (optional|required) for pickup bookings$/.exec(value)
  if (field) return { action: 'field' as const, name: field[1] === 'postal pin' ? 'pin' as const : 'address' as const,
    required: field[2] === 'required' }
  const edit = /^(?:prepare a change to )?(allow|deny) (.+) at this outlet$/.exec(value)
  if (!edit) return
  for (const role of staffRoles) {
    const label = staffRoleLabels[role].toLowerCase()
    const key = actions.find(item => label + ' ' + actionLabels[item].toLowerCase() === edit[2])
    if (key) return { action: 'grant' as const, role, key, allow: edit[1] === 'allow' }
  }
}

export type PolicyIntent = NonNullable<ReturnType<typeof policyPrompt>>
export function policyMention(text: string) {
  return /pre[ -]?order (?:settings|permissions)|postal pin|billing address|at this outlet/i.test(text)
}
