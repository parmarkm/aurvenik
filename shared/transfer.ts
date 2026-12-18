import type { BatchDispatch, BatchPlan } from './batches'
import { planCode, planNumber } from './planCode'
import { z } from 'zod'

export const transferFields = {
  dispatchId: z.uuid().optional(),
  pieces: z.array(z.int().min(1).max(999)).min(1).max(999).optional(),
}

export function countedPieces({ pieces, quantity }: { pieces?: number[]; quantity: number }) {
  return !pieces || (pieces.length === quantity && new Set(pieces).size === quantity)
}

export function pieceCode(batch: number, piece: number) {
  if (!Number.isInteger(piece) || piece < 1 || piece > 999) throw new RangeError('Invalid piece number.')
  return 'U' + planCode(batch).slice(1) + String(piece).padStart(3, '0')
}

export function readPiece(text: string, batch: number) {
  const code = text.trim()
  if (/^\d{1,3}$/.test(code)) return Number(code) || undefined
  const full = /^u(\d{6,10})(\d{3})$/i.exec(code)
  if (full && planNumber('P' + full[1]) === batch) return Number(full[2]) || undefined
}

type History = Pick<BatchPlan, 'dispatches' | 'receipts' | 'waste'>
export type DispatchBalance = {
  send: BatchDispatch; ordinal: number; accepted: number; expired: number
  remaining: number; waiting?: number[]; inferred: number
}

// Old unlinked receipts used the oldest outstanding dispatch. Direct stock never touched dispatches.
function sentRows(plan: History) {
  let legacy = (plan.receipts ?? []).reduce((n, r) => n + (r.fromDispatch && !r.dispatchId ? r.quantity : 0), 0)
  return (plan.dispatches ?? []).map((send, index) => {
    const inferred = Math.min(legacy, send.quantity)
    legacy -= inferred
    return {
      send, ordinal: index + 1, accepted: inferred, inferred, expired: 0, remaining: send.quantity - inferred,
      waiting: send.pieces,
    }
  })
}

function account(row: DispatchBalance, quantity: number, pieces?: number[]) {
  row.remaining -= quantity
  if (pieces && row.waiting) {
    const removed = new Set(pieces)
    row.waiting = row.waiting.filter(piece => !removed.has(piece))
  }
}

export function dispatchBalances(plan: History): DispatchBalance[] {
  const rows = sentRows(plan)
  const byId = new Map(rows.map(row => [row.send.operationId, row]))
  for (const receipt of plan.receipts ?? []) {
    if (!receipt.fromDispatch || !receipt.dispatchId) continue
    const row = byId.get(receipt.dispatchId)
    if (!row) continue
    row.accepted += receipt.quantity
    account(row, receipt.quantity, receipt.pieces)
  }
  for (const entry of plan.waste ?? []) {
    if (!entry.expiredTransfer) continue
    for (const link of entry.dispatchLinks ?? []) {
      const row = byId.get(link.dispatchId)
      if (!row) continue
      row.expired += link.quantity
      account(row, link.quantity, link.pieces)
    }
  }
  return rows
}

export function unusedPieces(plan: Pick<BatchPlan, 'output' | 'dispatches'>) {
  const used = new Set(plan.dispatches?.flatMap(row => row.pieces ?? []))
  return Array.from({ length: plan.output?.quantity ?? 0 }, (_, i) => i + 1).filter(piece => !used.has(piece))
}
