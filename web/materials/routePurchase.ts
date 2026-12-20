import { resolvePurchaseLines } from '../../shared/purchaseLines'
import { lookupProfile } from './suppliers/supplierDraft'
import { procurementStatus, type ProcurementRecord } from '../../shared/procurement'
import { procurementPrompt } from '../../shared/procurementPrompt'
import type { MaterialBook } from '../api'
import type { Location } from './useMaterialLocation'
import type { PurchaseDraft } from './purchasing'

type PurchaseNavigation = Pick<Location, 'purchasing' | 'editSupplier' | 'suppliers' | 'notify' | 'readDocument' | 'receive'>
type Command = NonNullable<ReturnType<typeof procurementPrompt>>
type Linked = Extract<Command, { action: 'order' | 'quote' }>

function fromSource(command: Linked, source?: ProcurementRecord): PurchaseDraft {
  const base = { action: command.action, supplier: command.supplier }
  if (source?.action === 'quote') return {
    ...base, quoteId: source.operationId, indentId: source.indentId, supplier: source.supplier,
  }
  if (source?.action === 'indent') return { ...base, indentId: source.operationId, neededBy: source.neededBy }
  return base
}

type NewPurchase = Linked | Extract<Command, { action: 'indent' }>

function propose(command: NewPurchase, book: MaterialBook, nav: PurchaseNavigation, source?: ProcurementRecord) {
  const base: PurchaseDraft = command.action === 'indent' ? { action: command.action } : fromSource(command, source)
  const request = { ...base, ...command.terms }
  const items = 'item' in command && command.item ? [command.item] : command.lines
  if (!items) return nav.purchasing({ request })
  const lines = resolvePurchaseLines(items, book.items)
  if (!lines) return nav.notify('Check each material code, name and unit. Use one line per material.')
  nav.purchasing({ request: { ...request, lines } })
}

function supplier(command: Extract<Command, { name: string }>, book: MaterialBook, nav: PurchaseNavigation) {
  const { name, suggestion } = command
  if (!suggestion) return nav.editSupplier(name)
  const existing = lookupProfile(book.procurement ?? [], name)
  if (!existing && suggestion.intent === 'edit') return nav.notify('Choose an exact supplier name before editing.')
  if (existing && suggestion.intent === 'create') return nav.notify('This supplier already exists. Edit the existing profile.')
  nav.editSupplier(name, suggestion)
}

function linked(command: Command, book: MaterialBook, nav: PurchaseNavigation) {
  const records = book.procurement ?? []
  const ref = 'source' in command ? command.source : undefined
  const matches = ref && records.filter(row => row.number === ref.number && row.action === ref.kind)
  const source = matches?.length === 1 ? matches[0] : undefined
  if (ref && !source) return nav.notify('Check the document number and refresh Inventory management.')
  const status = source && procurementStatus(source, records, book.bills)
  if (command.action === 'order' || command.action === 'quote') {
    if (source && status !== 'open') return nav.notify('Choose an open document.')
    return propose(command, book, nav, source)
  }
  if (!source) return
  if (command.action === 'receive' && source.action === 'order') {
    if (status !== 'open' && status !== 'partial') return nav.notify('This order is already received or closed.')
    return nav.receive(source)
  }
  if (command.action === 'close') return nav.purchasing({ closeTargetId: source.operationId, closeReason: command.reason })
  return nav.purchasing({ showTargetId: source.operationId })
}

export function routePurchase(command: Command, book: MaterialBook, nav: PurchaseNavigation) {
  if (command.action === 'document') return nav.readDocument(command.kind)
  if (command.action === 'supplier') return supplier(command, book, nav)
  if (command.action === 'suppliers') return nav.suppliers(command.name)
  if (command.action === 'purchasing') return nav.purchasing({ startTab: command.tab })
  if (command.action === 'low') return nav.purchasing({ lowStock: true })
  if (command.action === 'indent') return propose(command, book, nav)
  return linked(command, book, nav)
}
