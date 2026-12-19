import { privatePrompt } from '../staffPrompt'

export type BookIntent = { action: 'chart' | 'account'; fields?: Record<string, string> }

export function mentionsBooks(value: string) {
  return /\b(?:books|chart of accounts|ledger accounts?|(?:asset|liability|equity|income|expense) accounts?|accounting periods?|opening balances?|open balances|journals?|reverse entry|trial balances?)\b/i.test(value.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\s_-]+/g, ' '))
}

export function bookPrompt(value: string): BookIntent | undefined {
  if (value.length > 500 || /[;\r\n]/u.test(value) || privatePrompt(value)) return
  const text = value.trim().replace(/ +/g, ' ').replace(/^please /i, '').replace(/[?.]$/, '')
  if (/\b(?:and|then|also) (?:save|create|add|post|confirm|approve|open|show|lock|reverse)\b/i.test(text)) return
  if (/^(?:show|list|open|view) (?:the |my |our )?(?:books|chart of accounts|ledger accounts)$/i.test(text)) {
    return { action: 'chart' }
  }
  if (/^(?:add|create) (?:a )?ledger account$/i.test(text)) return { action: 'account' }
  const account = /^(?:add|create) (?:an? )?(asset|liability|equity|income|expense) account ([\w.-]+) (.+)$/i.exec(text)
  if (account) return { action: 'account', fields: { category: account[1].toLowerCase(), code: account[2], name: account[3] } }
}
