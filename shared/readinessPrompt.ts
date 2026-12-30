// Selection happens in the authorized editor. A label alone never resumes an order.
export function readinessPrompt(text: string) {
  const value = text.trim().replace(/ +/g, ' ').replace(/^please /i, '').replace(/[?.!]$/, '')
  if (/^(?:can i charge this order|check (?:this|the) basket again)$/i.test(value)) return {}
  const label = /^recheck (?:the )?order for (.{1,40})$/i.exec(value)?.[1]
  if (label && !/[,;:&+!?/]|\b(?:and|or|then|also|discard|cancel|refund|pay|print|confirm)\b/iu.test(label)) return { label }
}

export function billReviewPrompt(text: string) {
  if (/^(?:please +)?check whether i can issue this order[?.!]?$/i.test(text.trim().replace(/ +/g, ' '))) return true
}

export function mentionsReadiness(text: string) {
  return /\b(?:recheck|charge this order|check (?:this|the) basket|issue this order)\b/i.test(text)
}
