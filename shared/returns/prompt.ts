import { receiptNumber, type ReturnAction } from './index'

const requests = [
  ['lookup', /^(?:show|check) (?:the )?(?:sale )?(?:return|refund) for (?:receipt|bill) #?(\d{1,10})$/],
  ['approve', /^(?:review|approve) (?:the )?(?:sale )?(?:return|reversal|refund) for (?:receipt|bill) #?(\d{1,10})$/],
  ['record', /^record (?:the )?(?:sale )?refund for (?:receipt|bill) #?(\d{1,10})$/],
] as const

export function returnPrompt(text: string): { action: ReturnAction; receipt?: number } | undefined {
  const value = text.trim().toLowerCase().replace(/ +/g, ' ').replace(/^please /, '').replace(/[.?!]$/, '')
  if (/^(?:show|open) (?:the )?sale returns$/.test(value)) return { action: 'list' }
  if (/^review (?:the )?(?:reversal|return) for this (?:bill|receipt)$/.test(value)) return { action: 'approve' }
  for (const [action, pattern] of requests) {
    const match = pattern.exec(value)
    if (!match) continue
    const receipt = receiptNumber.safeParse(Number(match[1]))
    if (receipt.success) return { action, receipt: receipt.data }
  }
}

// Even incomplete or mixed financial requests stay local. Leave advance
// refunds and the separate Books journal reversal with their own handlers.
export function mentionsReturn(text: string) {
  const value = text.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ')
  if (/\bsales?[ -]*returns?\b/i.test(value)) return true
  // Supplier stock returns use a purchase bill, never a retail receipt.
  const retail = value.replace(/\bpurchase bills?\b/gi, '')
  if (/\b(?:refund|return|reversal)\w*/i.test(retail) && /\b(?:receipt|bill|sale)s?(?:\b|(?=\d))/i.test(retail)) return true
  return /\brefund\w*/i.test(value) && !/\b(?:advance\w*|pre[ -]?order\w*)\b/i.test(value)
}
