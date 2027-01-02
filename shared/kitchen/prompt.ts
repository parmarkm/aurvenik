import { kitchenNumber } from './progress'

const numbered = [
  ['ticket', /^(?:show|check) (?:the )?(?:kitchen )?ticket #?(\d{1,10})$/],
  ['start', /^start preparing (?:the )?(?:kitchen )?ticket #?(\d{1,10})$/],
  ['ready', /^mark (?:the )?(?:kitchen )?ticket #?(\d{1,10}) (?:as )?ready$/],
  ['handoff', /^hand off (?:the )?(?:kitchen )?ticket #?(\d{1,10})$/],
] as const

export function kitchenPrompt(text: string) {
  const value = text.trim().toLowerCase().replace(/ +/g, ' ').replace(/^please /, '').replace(/[.?!]$/, '')
  if (/^(?:show|open) (?:the )?kitchen (?:queue|tickets)$/.test(value)) return { action: 'queue' as const }
  for (const [action, pattern] of numbered) {
    const match = pattern.exec(value)
    if (!match) continue
    const ticket = kitchenNumber.safeParse(Number(match[1]))
    if (ticket.success) return { action, ticket: ticket.data }
  }
}

// Keep malformed and mixed requests local. Preserve the existing KOT
// preview by held label and the separate cancellation lookup.
export function mentionsKitchen(text: string) {
  const value = text.normalize('NFKC').replace(/\p{Cf}/gu, '').trim().replace(/\s+/g, ' ')
  if (/\bhand[ -]*off\b/i.test(value)) return true
  if (/^(?:please )?(?:show|print|reprint) (?:the )?(?:kitchen ticket|kot) for /i.test(value)) return false
  if (/\bkitchen[ -]*(?:queue|progress|status|tickets?|preparation)(?:\b|(?=\d))/i.test(value)) return true
  return /\b(?:show|check|start preparing|mark) (?:the )?(?:tickets?|kot)(?:\b|(?=\d))/i.test(value)
}
