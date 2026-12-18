export type CartPrompt =
  | { action: 'list'; code?: undefined }
  | { action: 'recover' | 'release'; code: string }

export function cartPrompt(text: string): CartPrompt | undefined {
  const phrase = text.trim().replace(/\s+/g, ' ').replace(/^please /i, '').replace(/[.!?]$/, '')
  if (/^(?:show|list|view|open) (?:me )?(?:the |my )?open carts$/i.test(phrase)) return { action: 'list' }
  const match = /^(recover|release) cart #?([0-9a-f]{8})$/i.exec(phrase)
  if (match) return { action: /^recover$/i.test(match[1]) ? 'recover' : 'release', code: match[2].toUpperCase() }
}

export function mentionsCartPrompt(text: string) {
  return /\b(?:open\s+carts|(?:recover|release)\b.*\bcarts?)\b/i.test(text.replace(/\s+/g, ' '))
}

export function cartCode(orderId: string) {
  return orderId.slice(0, 8).toUpperCase()
}

// Only manual selection can resolve a collision. The write always uses the entire ID.
export function referencedCart<T extends { orderId: string }>(carts: T[], code: string) {
  const matches = carts.filter(cart => cartCode(cart.orderId) === code)
  return matches.length === 1 ? matches[0] : undefined
}
