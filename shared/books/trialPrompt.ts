import { codeSchema } from './posting'
import type { BookIntent } from './intent'

const overview = /^(?:show|view|open) (?:the )?(?:opening trial balance|trial balance(?: for (?:period starting )?(\d{4}-\d\d-\d\d))?)$/i
const account = /^(?:show|explain|inspect) (?:the )?(?:balance for )?ledger account (\S+) for (?:opening balances?|(?:period starting )?(\d{4}-\d\d-\d\d))$/i

// Require an explicit time scope for account explanations. Never guess the current period.
export function trialPrompt(text: string): BookIntent | undefined {
  const trial = overview.exec(text)
  if (trial) return { action: 'trial', fields: { scope: trial[1] ?? 'opening' } }
  const focus = account.exec(text)
  if (!focus) return
  const code = codeSchema.safeParse(focus[1]).data
  if (code) return { action: 'trial', fields: { scope: focus[2] ?? 'opening', code } }
}
