import type { BillDraft, BillOrder, BillingContext, BillingPreview } from '../../../shared/billing'
import { previewBilledStock } from '../checkout'
import { tradingWindow } from '../tradingDay'
import type { Reader } from './rows'

export function quantities(order: BillOrder) {
  return order.lines.map(({ productId, quantity }) => ({ productId, quantity }))
}

export function readyDay(readyAt: string) {
  return tradingWindow(new Date(readyAt), '00:00').day
}

export async function allocation(
  tx: Reader, { id, change }: BillDraft, context: BillingContext, output: Omit<BillingPreview, 'proof'>,
  bind?: (value: unknown) => void,
) {
  if (change.kind !== 'preorder' && change.kind !== 'fulfil' && change.kind !== 'issue') return
  if (context.receipt) return context.receipt.batches
  const order = change.kind === 'fulfil' ? output.document!.order : change.order
  const request = {
    orderId: change.kind === 'fulfil' ? change.original : id,
    items: quantities(order), preorder: change.kind === 'fulfil',
    readyDay: change.kind === 'preorder' ? readyDay(change.readyAt) : undefined,
  }
  return previewBilledStock(tx, request, new Date(context.now), bind)
}
