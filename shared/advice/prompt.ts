import { menuProductSchema } from '../products'

export type AdviceRequest = { product?: string; target?: number; history?: boolean }

const overview = /^what should (?:i|we) (?:bake|make|produce|prepare)(?: today)?$/i
const open = /^(?:(?:show|view|open|check) (?:me )?)?production advice(?: for (.+))?$/i
const scenario = /^(.+) with (?:a )?sales target of (\d{1,4})$/i
const quantity = /^how many (.+) should (?:i|we) (?:bake|make|produce|prepare|serve)(?: today)?$/i

const action = /^(?:add|approve|buy|cancel|change|charge|confirm|create|delete|dispatch|draft|edit|order|pay|plan|print|receive|record|save|send|set|show|start|update)\b/i

function oneProduct(name: string) {
  if (/[?,!]|\b(?:then|also|today|tomorrow|yesterday|targets?)\b/i.test(name)) return
  const more = name.split(/(?:\band\b|&) /i).slice(1)
  if (more.some(part => action.test(part))) return
  const product = menuProductSchema.shape.name.safeParse(name)
  if (product.success) return product.data
}

export function advicePrompt(text: string): AdviceRequest | undefined {
  if (/[;\n\r]/.test(text) || text.length > 500) return
  const clean = text.trim().replace(/ +/g, ' ').replace(/[?.]$/, '')
  const history = /^(?:(?:show|view|open|check) (?:me )?)?forecast (?:accuracy|history|learning)(?: for (.+))?$/i.exec(clean)
  if (history) {
    if (!history[1]) return { history: true }
    const product = oneProduct(history[1])
    return product ? { product, history: true } : undefined
  }
  const view = open.exec(clean)
  if (view && (!view[1] || /^today$/i.test(view[1]))) return {}
  if (overview.test(clean)) return {}
  // Without a sales target, “Check production for …” is a dashboard search.
  const details = view?.[1] ?? /^check production for (.+)$/i.exec(clean)?.[1]
  const goal = details ? scenario.exec(details) : undefined
  const name = goal?.[1] ?? view?.[1] ?? quantity.exec(clean)?.[1]
  const product = name && oneProduct(name)
  if (product) return goal ? { product, target: Number(goal[2]) } : { product }
}

// Keep incomplete or mixed advice requests out of batch proposals and model inference.
export function mentionsAdvice(text: string) {
  return /\b(?:production\s+advice|forecast\s+(?:accuracy|history|learning)|sales?\s+targets?)\b/i.test(text)
    || /\b(?:what|how many\b[^?]*)\s+(?:should|can)\s+(?:i|we)\s+(?:bake|make|produce|prepare|serve)\b/i.test(text)
}
