import { postingPrompt } from './postingPrompt'
import { privatePrompt } from '../staffPrompt'

export type BookIntent = { action: 'chart' | 'account' | 'period' | 'periods' | 'history' | 'opening' | 'journal' | 'entries' | 'reverse' | 'lock'; fields?: Record<string, string> }

export function mentionsBooks(value: string) {
  return /\b(?:books|book entries|chart of accounts|ledger accounts?|(?:asset|liability|equity|income|expense) accounts?|accounting periods?|opening balances?|open balances|journals?|(?:debit|credit) [a-z0-9.]+ (?:₹?\d+)|reverse (?:book )?entry|trial balances?)\b/i.test(value.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\s_-]+/g, ' '))
}

export function bookPrompt(value: string): BookIntent | undefined {
  if (value.length > 500 || /[;\r\n]/u.test(value) || privatePrompt(value)) return
  const text = value.trim().replace(/ +/g, ' ').replace(/^please /i, '').replace(/[?.]$/, '')
  if (/\b(?:and|then|also) (?:save|create|add|post|confirm|approve|open|show|lock|reverse)\b/i.test(text)) return
  if (/^(?:show|list|open|view) (?:the |my |our )?(?:books|chart of accounts|ledger accounts)$/i.test(text)) {
    return { action: 'chart' }
  }
  if (/^(?:show|open|view) (?:the )?books history$/i.test(text)) return { action: 'history' }
  if (/^(?:show|list|view) (?:the )?accounting periods$/i.test(text)) return { action: 'periods' }
  if (/^(?:show|list|view) (?:the )?book entries$/i.test(text)) return { action: 'entries' }
  const lock = /^lock (?:the )?accounting period starting (\d{4}-\d\d-\d\d)$/i.exec(text)
  if (lock) return { action: 'lock', fields: { start: lock[1] } }
  const reverse = /^reverse (?:book )?entry #?([1-9]\d{0,9})$/i.exec(text)
  if (reverse) return { action: 'reverse', fields: { original: reverse[1] } }
  const posting = postingPrompt(text)
  if (posting) return posting
  const period = /^(?:add|open|create) (?:an )?accounting period(?: from (\d{4}-\d\d-\d\d) to (\d{4}-\d\d-\d\d))?$/i.exec(text)
  if (period) return { action: 'period', fields: { start: period[1] ?? '', end: period[2] ?? '' } }
  if (/^(?:add|create) (?:a )?ledger account$/i.test(text)) return { action: 'account' }
  const account = /^(?:add|create) (?:an? )?(asset|liability|equity|income|expense) account ([\w.-]+) (.+)$/i.exec(text)
  if (account) return { action: 'account', fields: { category: account[1].toLowerCase(), code: account[2], name: account[3] } }
}
