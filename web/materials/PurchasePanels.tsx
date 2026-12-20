import { useDuty } from '../StaffGate'
import type { Settings } from '../../shared/settings'
import type { DocumentDraft, DocumentKind } from '../../shared/purchaseDocument'
import type { MaterialBook } from '../api'
import { Bills } from './bills/Bills'
import { pendingPurchaseBill } from './bills/pending'
import { pendingSettlement } from './bills/settlementRecovery'
import { ReadPurchase } from './documents/ReadPurchase'
import { PriceHistory } from './prices/PriceHistory'
import { Procurement } from './procurement/Procurement'
import { SupplierEditor } from './suppliers/SupplierEditor'
import { Suppliers } from './suppliers/Suppliers'
import type { Purchasing } from './usePurchasing'
import type { Workspace } from './useStockWorkspace'

type Props = {
  book: MaterialBook; refresh: () => void; settings: Settings; nav: Workspace; save: Purchasing['save']
}

function openDocument(nav: Workspace, kind: DocumentKind, draft: DocumentDraft) {
  nav.readDocument(undefined)
  if (kind === 'invoice') return nav.go('bills', { action: 'new', document: draft })
  const { supplier, reference, date, validUntil, neededBy, lines } = draft
  const notes = kind !== 'quote' && reference ? 'Source ' + reference + (date ? ' · ' + date : '') : undefined
  nav.purchasing({ request: { action: kind, supplier, reference, date: date ?? '', validUntil, neededBy, lines, notes } })
}

export function PurchaseDialogs({ book, nav, save }: Pick<Props, 'book' | 'nav' | 'save'>) {
  const canReceive = useDuty('materialReceipt')
  return <>
    {nav.supplier !== undefined && <SupplierEditor records={book.procurement ?? []} name={nav.supplier} values={nav.suggestion?.values}
      close={() => nav.editSupplier(undefined)} save={save}/>}
    {nav.document && (nav.document !== 'invoice' || canReceive) && <ReadPurchase initial={nav.document} items={book.items} close={() => nav.readDocument(undefined)}
      continueWith={(kind, draft) => openDocument(nav, kind, draft)}/>}
  </>
}

export function PurchasePanels({ book, refresh, settings, nav, save }: Props) {
  const canReceive = useDuty('materialReceipt')
  const { target } = nav
  const data = { book, records: book.procurement ?? [], save }
  const invoice = (supplier: string, invoiceNumber: string) => nav.go('bills', { action: 'print', supplier, invoiceNumber })
  function scan(kind: DocumentKind) {
    if ((canReceive && pendingPurchaseBill()) || pendingSettlement()) return nav.go('bills')
    nav.readDocument(kind)
  }
  if (nav.page === 'prices') return <PriceHistory key={target.key} book={book} request={target.price} onInvoice={invoice}/>
  if (nav.page === 'suppliers') return <Suppliers key={target.key} {...data} refresh={refresh} query={target.supplier}
    bill={supplier => nav.go('bills', { action: 'new', supplier })} edit={nav.editSupplier}
    quote={supplier => nav.purchasing({ request: { action: 'quote', supplier } })}
    order={supplier => nav.purchasing({ request: { action: 'order', supplier } })}
    showPurchase={showTargetId => nav.purchasing({ showTargetId })}/>
  if (nav.page === 'purchasing') return <Procurement key={target.key} {...data} {...target.purchase} settings={settings}
    receive={nav.receive} readDocument={() => scan('quote')} addSupplier={name => nav.editSupplier(name ?? '')}
    showBill={bill => invoice(bill.supplier, bill.invoiceNumber)}/>
  return <Bills key={target.key} items={book.items} bills={book.bills} settlements={book.settlements} view={book.view}
    showOrder={showTargetId => nav.purchasing({ showTargetId })} records={data.records} scan={() => scan('invoice')} target={target.bill} saved={refresh}/>
}
