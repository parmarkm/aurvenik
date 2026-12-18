import { findMaterial } from '../../shared/materialCatalog'
import { procurementStatus, type ProcurementRecord } from '../../shared/procurement'
import { procurementPrompt } from '../../shared/procurementPrompt'
import type { MaterialBook } from '../api'
import type { Location } from './useMaterialLocation'
import type { PurchaseDraft } from './purchasing'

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

function linked(command: Command, book: MaterialBook, nav: Location) {
  const records = book.procurement ?? []
  const ref = 'source' in command ? command.source : undefined
  const source = ref && records.find(row => row.number === ref.number && row.action === ref.kind)
  if (ref && !source) return nav.notify('Check the document number and refresh Inventory management.')
  const status = source && procurementStatus(source, records, book.bills)
  if (command.action === 'order' || command.action === 'quote') {
    if (source && status !== 'open') return nav.notify('Choose an open document.')
    return nav.purchasing({ request: fromSource(command, source) })
  }
  if (!source) return
  if (command.action === 'receive' && source.action === 'order') {
    if (status !== 'open' && status !== 'partial') return nav.notify('This order is already received or closed.')
    return nav.receive(source)
  }
  if (command.action === 'close') return nav.purchasing({ closeTargetId: source.operationId })
  return nav.purchasing({ showTargetId: source.operationId })
}

export function routePurchase(command: Command, book: MaterialBook, nav: Location) {
  if (command.action === 'document') return nav.readDocument(command.kind)
  if (command.action === 'supplier') return nav.editSupplier(command.name)
  if (command.action === 'suppliers') return nav.suppliers(command.name)
  if (command.action === 'purchasing') return nav.purchasing({ startTab: command.tab })
  if (command.action === 'low') return nav.purchasing({ lowStock: true })
  if (command.action !== 'indent') return linked(command, book, nav)
  if (!command.item) return nav.purchasing({ request: { action: 'indent' } })
  const { kind, name, quantity } = command.item
  const item = findMaterial(book.items, kind, name)
  if (!item) return nav.notify('Check the material code, name and unit before raising an indent.')
  nav.purchasing({ request: { action: 'indent', lines: [{ code: item.code, quantity }] } })
}
