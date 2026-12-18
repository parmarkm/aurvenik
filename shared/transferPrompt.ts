import { register, route, type Access } from '../modules/operations/index'

type TransferIntent = { number: number; ordinal?: number; pieces?: number[] } & (
  | { action: 'history' }
  | { action: 'labels'; labels: number }
  | { action: 'send'; dispatching: number }
  | { action: 'receive'; receiving: number }
  | { action: 'expired'; expiredTransfer: number; location: 'bakery' | 'outlet' }
)

export function transferPermission(intent: TransferIntent): Access {
  switch (intent.action) {
    case 'history': case 'labels': return 'shared'
    case 'send': return 'dispatch'
    case 'receive': return 'receive'
    case 'expired': return intent.location === 'bakery' ? 'dispatch' : 'receive'
  }
}

function pieceList(value: string) {
  const match = /^pieces? (\d{1,3}(?:, ?\d{1,3})*)$/.exec(value)
  if (!match) return
  const numbers = match[1].split(',').map(Number)
  if (numbers.every(n => n > 0) && new Set(numbers).size === numbers.length) return numbers
}

function incoming(text: string, number: number): TransferIntent | undefined {
  const match = /^(receive|return) (expired )?(.+) from dispatch #?(\d{1,3}) of$/.exec(text)
  if (!match || !Number(match[4])) return
  const pieces = pieceList(match[3])
  const quantity = pieces?.length ?? Number(/^(\d{1,3}) units?$/.exec(match[3])?.[1])
  if (!quantity) return
  const choice = { number, ordinal: Number(match[4]), ...(pieces && { pieces }) }
  if (match[2]) {
    const location = match[1] === 'receive' ? 'outlet' : 'bakery'
    return { ...choice, action: 'expired', expiredTransfer: quantity, location }
  }
  if (match[1] === 'receive') return { ...choice, action: 'receive', receiving: quantity }
}

export function transferPrompt(text: string): TransferIntent | undefined {
  const phrase = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.?]$/, '')
  const match = /^(.+) batch #?(\d{1,10})$/.exec(phrase)
  const number = Number(match?.[2])
  if (!match || !number || number > 2_147_483_647) return
  const request = match[1]
  if (request === 'show dispatches for') return { action: 'history', number }
  const labels = Number(/^print piece labels for dispatch #?(\d{1,3}) of$/.exec(request)?.[1])
  if (labels) return { action: 'labels', number, labels }
  const send = /^(?:dispatch|send) (.+) from$/.exec(request)
  const pieces = send && pieceList(send[1])
  if (pieces) return { action: 'send', number, pieces, dispatching: pieces.length }
  return incoming(request, number)
}

export function mentionsTransfer(text: string) {
  return /\bdispatch(?:es)?\b|\bpiece labels?\b|\b(?:send|receive|return)\b.*\bpieces?\b/i.test(text)
}

export const transferOperation = register('shipment', transferPrompt, intent => {
  const policy = intent.action === 'history' ? 'read' : intent.action === 'labels' ? 'manual' : 'review'
  return route('batch', policy, transferPermission(intent))
})
