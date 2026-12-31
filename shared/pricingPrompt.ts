// Treat these as reads of the selected basket. No amounts or offer data from text.
export function totalPrompt(text: string) {
  const value = text.trim().replace(/ +/g, ' ').replace(/^please /i, '').replace(/[?.!]$/, '')
  if (/^(?:explain this bill|review (?:the )?total|show (?:this bill['’]s |the )?(?:gst|bill) breakdown)$/i.test(value)) return true
}

export function mentionsPricing(text: string) {
  return /\b(?:explain +this +bill|review +(?:the +)?total|(?:gst|bill) +breakdown|discounts?)\b/i.test(text)
}
