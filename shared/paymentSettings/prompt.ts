export function paymentSettingsPrompt(text: string) {
  const value = text.trim()
  if (/^(show|open|view) (?:the )?payment settings[.!?]?$/i.test(value)) return { action: 'open' as const }
  const drafts = /^(enable|disable) demand drafts[.!?]?$/i.exec(value)
  if (drafts) return { action: 'drafts' as const, enabled: drafts[1].toLowerCase() === 'enable' }
  if (/^test (?:the )?simulated payment gateway[.!?]?$/i.test(value)) return { action: 'test' as const }
}

export function mentionsPaymentSettings(text: string) {
  return /\b(?:payment settings|payment gateway|merchant credentials?)\b/i.test(text)
}
