import { stockPromptTarget } from './menuStockPrompt'
import { purchaseSchema } from './purchases'

type Request = { barcode?: string; name?: string; quantity?: number; lot?: string; manufactured?: string; expiry?: string }

export function productReceivingPrompt(text: string) {
  if (/^(?:open )?receive products?[.?]?$/i.test(text.trim())) return { action: 'open' }
}

export function purchasePrompt(text: string): Request | undefined {
  if (/[;\r\n]|\b(?:and|then) (?:confirm|receive|charge|post|sell|pay|save|add|issue)\b/i.test(text)) return
  const phrase = text.trim().replace(/ +/g, ' ').replace(/[.?]$/, '')
  if (/^receive (?:purchase|resale product)$/i.test(phrase)) return {}
  const match = /^receive ([1-9]\d{0,2}) of (.+?)(?:, lot ([^,]+), mfg (\d{4}-\d\d-\d\d), exp (\d{4}-\d\d-\d\d))?$/i.exec(phrase)
  if (!match) return
  if (/,\s*(?:lot|mfg|exp)\b/i.test(match[2])) return
  const product = stockPromptTarget(match[2].toLowerCase())
  if (!product) return
  const base = { ...product, quantity: Number(match[1]) }
  if (!match[3]) return base
  const lot = purchaseSchema.shape.lot.safeParse(match[3])
  const manufactured = purchaseSchema.shape.manufactured.safeParse(match[4])
  const expiry = purchaseSchema.shape.expiry.safeParse(match[5])
  if (!lot.success || !manufactured.success || !expiry.success || expiry.data < manufactured.data) return
  return { ...base, lot: lot.data, manufactured: manufactured.data, expiry: expiry.data }
}
