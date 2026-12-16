type Request = { barcode?: string; quantity?: number }

export function purchasePrompt(text: string): Request | undefined {
  const phrase = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.?]$/, '')
  if (phrase === 'receive purchase') return {}
  const match = /^receive ([1-9]\d{0,2}) of barcode (\d{6,18})$/.exec(phrase)
  if (match) return { barcode: match[2], quantity: Number(match[1]) }
}
