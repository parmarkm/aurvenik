import { z } from 'zod'
import { codeSchema } from './books'

const id = z.uuid()
const instrument = z.string().trim().normalize().min(1).max(80).regex(/^[\p{L}\p{N} .()&/-]+$/u)
const reference = z.string().trim().toUpperCase().min(1).max(40).regex(/^[A-Z0-9/-]+$/)
const amount = z.int().positive().max(200_000_000_000_000)

const receive = z.strictObject({ action: z.literal('receive'), id, invoice: id, bank: instrument, reference, amount })
const clear = z.strictObject({ action: z.literal('clear'), id, draft: id, account: codeSchema })
const returned = z.strictObject({
  action: z.literal('return'), id, draft: id, reason: z.string().trim().min(1).max(200),
})
export const demandDraftCommand = z.discriminatedUnion('action', [receive, clear, returned])
export type DemandDraftCommand = z.infer<typeof demandDraftCommand>

type Stamp = { actor: string; at: string }
type Receipt = z.infer<typeof receive> & Stamp & { number: string }
type Resolution = (z.infer<typeof clear> | z.infer<typeof returned>) & Stamp & { invoice: string; amount: number; number: string }
export type DemandDraftEvent = Receipt | Resolution
export type DemandDraftRow = { received: Receipt; resolution?: Resolution }
export type DemandDraftView = {
  enabled: boolean; rows: DemandDraftRow[]; invoices: { id: string; number: string; available: number }[]
  accounts: { code: string; name: string }[]
}

export function demandDraftPrompt(text: string) {
  const value = text.trim()
  if (/^(?:show|open|view) demand drafts[.!?]?$/i.test(value)) return { action: 'list' as const }
  if (/^review demand draft clearance[.!?]?$/i.test(value)) return { action: 'clear' as const }
  if (/^review demand draft return[.!?]?$/i.test(value)) return { action: 'return' as const }
  const match = /^record (?:a )?demand draft for invoice ([a-z0-9][a-z0-9/-]{0,31})[.!?]?$/i.exec(value)
  if (match) return { action: 'receive' as const, invoice: match[1].toUpperCase() }
}

export function mentionsDemandDraft(text: string) {
  return /\bdemand drafts?\b/i.test(text)
}
