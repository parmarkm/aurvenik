import type { ProcurementEntry } from '../../shared/procurement'
import type { DocumentDraft } from '../../shared/purchaseDocument'
import type { BillTarget } from '../../shared/materialPrompt'

export type PurchaseOrder = ProcurementEntry<'order'>
export type PurchaseDraft = Partial<Omit<DocumentDraft, 'warnings' | 'total'>> & {
  action: 'indent' | 'order' | 'quote'
  indentId?: string
  quoteId?: string
}

export type PurchaseView = {
  startTab?: PurchaseDraft['action']
  request?: PurchaseDraft
  closeTargetId?: string
  closeReason?: string
  showTargetId?: string
  lowStock?: boolean
}

export type InvoiceTarget = BillTarget & { orderId?: string; document?: DocumentDraft }
