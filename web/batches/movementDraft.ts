import { useState } from 'react'
import { readPiece, type DispatchBalance } from '../../shared/transfer'

type Hint = { initial?: number; ordinal?: number; pieces?: number[] }
type Basis = Hint & { number: number; limit: number; rows?: DispatchBalance[]; available?: number[] }

export function enteredPieces(text: string, number: number, available: number[]) {
  const pieces: number[] = []
  if (!text.trim()) return { pieces }
  const options = new Set(available)
  for (const value of text.trim().replace(/,$/, '').split(',')) {
    const piece = readPiece(value, number)
    if (!piece || !options.has(piece)) return { pieces, issue: 'Choose only available piece numbers for this batch and dispatch.' }
    if (pieces.includes(piece)) return { pieces, issue: 'Piece ' + piece + ' appears twice. Remove the duplicate.' }
    pieces.push(piece)
  }
  return { pieces }
}

function resolveCount(basis: Basis, row: DispatchBalance | undefined, tracked: boolean, text: string, units: string) {
  const allowed = row?.waiting ?? (tracked ? basis.available : undefined)
  const { pieces, issue } = enteredPieces(text, basis.number, allowed ?? [])
  const limit = basis.rows ? row?.remaining ?? 0 : basis.limit
  const quantity = allowed ? pieces.length : Number(units)
  const valid = !issue && Number.isInteger(quantity) && quantity > 0 && quantity <= limit
  const input = { quantity, ...(row && { dispatchId: row.send.operationId }), ...(allowed && { pieces }) }
  return { input, limit, allowed, issue, valid }
}

export function useMovementDraft(basis: Basis) {
  const { number, rows, ordinal, initial } = basis
  const open = rows?.filter(row => row.remaining > 0) ?? []
  const [selection, choose] = useState(ordinal ?? (open.length === 1 ? open[0].ordinal : 0))
  const row = open.find(entry => entry.ordinal === selection)
  const [tracked, track] = useState(!!basis.pieces)
  const [units, set] = useState(initial ? String(initial) : '')
  const [text, write] = useState(basis.pieces?.join(', ') ?? '')
  const count = resolveCount(basis, row, tracked, text, units)
  function reset() { set(''); write('') }
  function select(value: number) { choose(value); reset() }
  function mode(value: boolean) { track(value); reset() }
  return { ...count, number, open, row, select, reset, mode, text, write, units, set }
}

export type MovementDraft = ReturnType<typeof useMovementDraft>
