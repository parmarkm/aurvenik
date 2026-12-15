import { staffRoles, type StaffRole } from './staff'

type Change = { action: 'create' | 'role'; username: string; role: StaffRole }
  | { action: 'enable' | 'disable' | 'reset'; username: string }
  | { action: 'open' }

function withRole(action: 'create' | 'role', username: string, name: string): Change | undefined {
  const role = staffRoles.find(role => role === name)
  if (role) return { action, username, role }
}

export function staffPrompt(text: string): Change | undefined {
  const prompt = text.trim().toLowerCase().replace(/\s+/g, ' ')
  if (/^(?:open|show|manage|list) (?:staff|staff accounts|permissions)$/.test(prompt)) return { action: 'open' }
  const create = /^(?:create|add) (?:staff )?([a-z-]+) ([a-z0-9][a-z0-9_.-]{0,47})$/.exec(prompt)
  if (create) return withRole('create', create[2], create[1])
  const change = /^change (?:role of )?([a-z0-9][a-z0-9_.-]{0,47}) to ([a-z-]+)$/.exec(prompt)
  if (change) return withRole('role', change[1], change[2])
  if (/^(enable|disable) ai$/.test(prompt)) return
  const existing = /^(enable|disable|reset password for) (?:staff )?([a-z0-9][a-z0-9_.-]{0,47})$/.exec(prompt)
  if (existing) return {
    action: existing[1] === 'enable' ? 'enable' : existing[1] === 'disable' ? 'disable' : 'reset',
    username: existing[2],
  }
}

// Account changes and secrets must stay out of inference requests, even on a partial match.
export function privatePrompt(text: string) {
  const prompt = text.normalize('NFKC').replace(/[_\s]+/g, ' ').trim()
  return /\b(?:pin(?:[- ]?code)?|pass[- ]?(?:word|code|phrase)|passwd)s?(?:\b|(?=\d))/i.test(prompt)
    || /\b(?:api[- ]?keys?|bearer|secret|access token|staff|credentials?|login|username)\b/i.test(prompt)
    || /^(?:create|add|enable|disable|reset|change role) (?:user|account|admin|chef|cashier|dispatch-helper|receiving-helper)\b/i.test(prompt)
}
