// Only complete requests without identifiers or prices may leave the composer.
function words(text: string) {
  return text.trim().replace(/ +/g, ' ').replace(/^please /i, '').replace(/[?.!]$/, '')
}

export function memberPrompt(text: string) {
  const value = words(text)
  if (/^(?:find (?:a |the )?member|verify (?:a member|membership))(?: for this order)?$/i.test(value)) return true
}

export function memberDiscountPrompt(text: string) {
  if (/^(?:show this order['’]s member discount|review (?:the )?member discount(?: for this order)?)$/i.test(words(text))) return true
}

// Normalize separators inside the card prefix only. Removing word boundaries
// after the prefix would turn a brand followed by a product into a card.
const prefix = /n[\s\p{P}\p{S}]*u[\s\p{P}\p{S}]*a[\s\p{P}\p{S}]*r[\s\p{P}\p{S}]*k/giu

function cardSuffix(rest: string) {
  if (/^(?:[a-z0-9]|\s*[\p{Pd}_#:/])/iu.test(rest)) return true
  if (/^\s+(?:[a-f0-9]\s*){15}[a-f0-9]\b/i.test(rest)) return true
  // Block a pasted code split into characters or separated from its prefix.
  if (/^(?:\s+[a-z0-9]){6,8}\b/i.test(rest)) return true
  const token = /^\s+([a-z0-9]{6,8})\b/i.exec(rest)?.[1]
  return !!token && (/\d/.test(token) || token === token.toUpperCase())
}

export function mentionsMember(text: string) {
  const value = text.normalize('NFKC').replace(/\p{Cf}/gu, '')
  if (/\b(?:members?|memberships?)(?:\b|(?=\d))/i.test(value)) return true
  for (const match of value.matchAll(prefix)) {
    if (cardSuffix(value.slice(match.index + match[0].length))) return true
  }
  return false
}

export function privateMemberInput(text: string) {
  return mentionsMember(text) && !memberPrompt(text) && !memberDiscountPrompt(text)
}
