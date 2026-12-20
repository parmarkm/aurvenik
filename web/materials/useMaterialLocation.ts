import type { SupplyIntent } from '../../shared/supplyPrompt'
import type { SupplierSuggestion } from '../../shared/supplierPrompt'
import { useState, type SetStateAction } from 'react'
import type { AlertRequest } from '../../shared/planning/prompt'
import type { MaterialItem } from '../../shared/materialCatalog'
import type { PriceRequest } from '../../shared/materialPrices'
import type { DocumentKind } from '../../shared/purchaseDocument'
import { pendingSettlement } from './bills/settlementRecovery'
import { pendingPurchaseBill } from './bills/pending'
import type { InvoiceTarget, PurchaseOrder, PurchaseView } from './purchasing'
import { initialSearch } from './StockTable'
import { useDuty } from '../StaffGate'

export type Page = 'stock' | 'bills' | 'history' | 'purchasing' | 'suppliers' | 'prices' | 'alerts'

type Destination = {
  bill?: InvoiceTarget
  purchase?: PurchaseView
  supplier?: string
  price?: PriceRequest
  alerts?: AlertRequest
  supply?: SupplyIntent
}

function useDialogs() {
  const [supplier, setSupplier] = useState<string>()
  const [suggestion, suggest] = useState<SupplierSuggestion>()
  function editSupplier(name: SetStateAction<string | undefined>, details?: SupplierSuggestion) {
    setSupplier(name)
    suggest(details)
  }
  const [document, readDocument] = useState<DocumentKind>()
  return { supplier, editSupplier, document, readDocument, ...(suggestion && { suggestion }) }
}

function useDestination() {
  const canReceive = useDuty('materialReceipt')
  const [page, setPage] = useState<Page>(() => (canReceive && pendingPurchaseBill()) || pendingSettlement() ? 'bills' : 'stock')
  const [code, select] = useState('')
  const [target, change] = useState<Destination & { key: number }>({ key: 0 })
  const [message, notify] = useState('')
  function visit(next: Page, destination: Destination) {
    notify('')
    select('')
    setPage(next)
    change(current => ({ key: current.key + 1, ...destination }))
  }
  return { visit, page, code, select, message, notify, target, canReceive }
}

export function useMaterialLocation() {
  const { visit, select, canReceive, ...location } = useDestination()
  const dialogs = useDialogs()
  const [query, update] = useState(initialSearch)
  function go(next: Page, bill?: InvoiceTarget, supply?: SupplyIntent) {
    if (bill?.action === 'new' && !canReceive) {
      return location.notify('Receiving supplier invoices is not assigned to this account at the bakery.')
    }
    visit(next, { bill, ...(supply && { supply }) })
  }
  function view(item: MaterialItem) {
    go('stock')
    select(item.code)
  }
  return {
    ...location, ...dialogs, go, view, query, update,
    alerts: (alerts: AlertRequest) => visit('alerts', { alerts }),
    purchasing: (purchase: PurchaseView) => visit('purchasing', { purchase }),
    suppliers: (supplier: string) => visit('suppliers', { supplier }),
    prices: (price: PriceRequest) => visit('prices', { price }),
    receive: (order: PurchaseOrder) => go('bills', { action: 'new', supplier: order.supplier, orderId: order.operationId }),
  }
}

export type Location = ReturnType<typeof useMaterialLocation>
