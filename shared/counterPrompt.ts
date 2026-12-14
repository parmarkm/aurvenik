import { planNumber } from './planCode'

export type CounterPrompt =
  | { task: 'order'; action: 'current' | 'cash' | 'clear' | 'return' }
  | { task: 'order'; action: 'scan'; batch: number }
  | { task: 'hold'; action: 'list' }

export function counterPrompt(text: string): CounterPrompt | undefined {
  const request = text.trim().toLowerCase().replace(/ +/g, ' ').replace(/^please /, '').replace(/[.!?]$/, '')
  const scan = /^(?:add|scan) (?:batch )?(?:barcode )?(p[0-9]+)$/.exec(request)
  if (scan) {
    const batch = planNumber(scan[1])
    if (batch) return { task: 'order', action: 'scan', batch }
  }
  if (/^(?:show|view|open) (?:me )?(?:the |my )?(?:current order|cart|basket)$/.test(request)) return { task: 'order', action: 'current' }
  if (/^(?:show|view|open|list) (?:me )?(?:the )?(?:held|saved) orders$/.test(request)) return { task: 'hold', action: 'list' }
  if (/^put (?:the )?(?:resumed |current )?order back$|^put back(?: (?:the )?(?:resumed |current )?order)?$/.test(request)) {
    return { task: 'order', action: 'return' }
  }
  if (/^clear (?:the |my )?(?:current order|(?:current )?(?:cart|basket))$/.test(request)) return { task: 'order', action: 'clear' }
  if (/^review (?:the )?cash (?:checkout|payment)$/.test(request)) return { task: 'order', action: 'cash' }
}
