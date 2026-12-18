import { materialKey } from '../../../shared/materials'
import { latestSuppliers } from '../../../shared/procurement'
import { billTotals, type BillInput } from '../../../shared/materialBills'
import { money } from '../../format'
import type { Draft } from './billDraft'
import { applyOrder, compareInvoice, openOrders, type ProcurementContext } from './orderMatch'

type Props = { context: ProcurementContext; draft: Draft; edit: (draft: Draft) => void }

function chooseOrder({ context, draft, edit }: Props, id: string) {
  const next = openOrders(context).find(row => row.operationId === id)
  if (!next) return edit({ ...draft, orderId: undefined })
  const started = draft.lines.some(row => row.material || row.quantity || row.amount || row.lot || row.tax || row.expiry)
  if (!started) return edit(applyOrder(draft, next, context.bills))
  edit({ ...draft, supplier: next.supplier, orderId: id })
}

export function OrderPicker(props: Props) {
  const { context, draft } = props
  const orders = openOrders(context)
  const order = orders.find(row => row.operationId === draft.orderId)
  if (!orders.length && !draft.orderId) return null
  const mismatch = (name: string) => !!draft.supplier.trim() && materialKey(name) !== materialKey(draft.supplier)
  return <div>
    <label className="workspace-label">Match purchase order
      <select className="workspace-control" value={draft.orderId ?? ''} onChange={e => chooseOrder(props, e.target.value)}>
        <option value="">Direct purchase · no PO</option>
        {orders.map(row => <option key={row.operationId} value={row.operationId} disabled={mismatch(row.supplier)}>
          PO-{row.number} · {row.supplier}
        </option>)}
      </select>
    </label>
    {!order && draft.orderId && <p role="alert" className="workspace-error">This PO is unavailable. Close and refresh Inventory management.</p>}
    {order && <p>Check actual quantities, amounts and tax. Remove undelivered lines for a partial receipt.</p>}
    {!order && !draft.orderId && draft.supplier && orders.some(row => !mismatch(row.supplier)) &&
      <p className="workspace-status">This supplier has an open PO. Select it above to apply this delivery.</p>}
  </div>
}

export function SupplierChoices({ context }: Pick<Props, 'context'>) {
  const active = latestSuppliers(context.records).filter(row => row.active)
  return <datalist id="invoice-suppliers">{active.map(row => <option key={row.operationId} value={row.supplier}/>)}</datalist>
}

export function checkInvoice(input: BillInput, context: ProcurementContext, total?: number) {
  const order = openOrders(context).find(row => row.operationId === input.orderId)
  if (input.orderId && !order) return 'PO is no longer open. Refresh Inventory management.'
  const changes = order ? compareInvoice(order, context.bills, input) : []
  if (typeof changes === 'string') return changes
  const difference = total !== undefined && billTotals(input.lines).total !== total
  return { order, changes, difference, total, review: !!changes.length || difference }
}

export function InvoiceCheck({ result, accepted, ready }: {
  result: ReturnType<typeof checkInvoice>; accepted: boolean; ready: (value: boolean) => void
}) {
  if (typeof result === 'string') return <p role="alert" className="workspace-error">{result}</p>
  const { order, changes, total, difference } = result
  return <>
    {order && <p className="workspace-status">Receiving against PO-{order.number} · {order.supplier}</p>}
    {(!!changes.length || difference) && <div className="workspace-error workspace-stack">
      {changes.map(({ code, subtotal, tax, actual }) => <p key={code}>{code} · PO for this quantity {money(subtotal)} + {money(tax)} tax.
        Invoice {money(actual.subtotal)} + {money(actual.tax)} tax.</p>)}
      {difference && total !== undefined && <p>Document total {money(total)} differs from the invoice above.</p>}
      <label><input type="checkbox" checked={accepted} onChange={event => {
        ready(event.target.checked)
      }}/> I verified the price and tax differences</label>
    </div>}
  </>
}
