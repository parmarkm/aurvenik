// The only intent that can leave the composer opens an empty private form.
export function memberPrompt(text: string) {
  const value = text.trim().replace(/ +/g, ' ').replace(/^please /i, '').replace(/[?.!]$/, '')
  if (/^(?:find (?:a |the )?member|verify (?:a member|membership))(?: for this order)?$/i.test(value)) return true
}

export function mentionsMember(text: string) {
  const value = text.normalize('NFKC').replace(/\p{Cf}/gu, '')
  if (/\b(?:members?|memberships?)(?:\b|(?=\d))/i.test(value)) return true
  if (/^(?:please +)?(?:preview|use|apply) (?:the )?nu['’]?ark (?:branding|preset|invoice template)[.!?]?$/i.test(value.trim())) return false
  return /nuark[a-z0-9]/i.test(value.replace(/[\s\p{P}\p{S}]+/gu, ''))
}

export function privateMemberInput(text: string) {
  return mentionsMember(text) && !memberPrompt(text)
}
