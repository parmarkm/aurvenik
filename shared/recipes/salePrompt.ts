import { menuKey } from '../products'

export function mentionsSaleReview(text: string) {
  return /\b(?:sale (?:review|approval)|(?:approv\w*|review|clear\w*) .{0,80}for sale|withdraw\w* .{0,80}(?:sale|clearance)|sale clearance)\b/i.test(menuKey(text))
}

export function salePrompt(text: string) {
  const input = menuKey(text).replace(/[.?!]$/, '')
  const review = /^(?:show|open) (?:the )?sale review for (.+)$/.exec(input)
  if (review) return { action: 'review' as const, product: review[1] }
  const approve = /^prepare (.+) for sale approval$/.exec(input)
  if (approve) return { action: 'approve' as const, product: approve[1] }
  const withdraw = /^review withdrawing (.+) from sale$/.exec(input)
  if (withdraw) return { action: 'withdraw' as const, product: withdraw[1] }
}
