import { stockPromptTarget } from './menuStockPrompt'

type Request = { barcode?: string; name?: string; quantity?: number }

export function productReceivingPrompt(text: string) {
  if (/^(?:open )?receive products?[.?]?$/i.test(text.trim())) return { action: 'open' }
}

export function purchasePrompt(text: string): Request | undefined {
  const phrase = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.?]$/, '')
  if (phrase === 'receive purchase' || phrase === 'receive resale product') return {}
  const match = /^receive ([1-9]\d{0,2}) of (.+)$/.exec(phrase)
  if (!match) return
  const product = stockPromptTarget(match[2])
  if (product) return { ...product, quantity: Number(match[1]) }
}
