import { useState } from 'react'
import { procurementStatus, remainingOrderLines } from '../../../shared/procurement'
import { formatQuantity, fromLegacy } from '../../../shared/supply'
import type { Context } from './choices'
import { Field, itemChoices, Select, Supplier, today, Units } from './Fields'

function orders({ book: { procurement, bills } }: Context) {
  return procurement.flatMap(order => {
    if (order.action !== 'order') return []
    if (!['open', 'partial'].includes(procurementStatus(order, procurement, bills))) return []
    return [{
      value: order.operationId, label: 'PO-' + order.number + ' · ' + order.supplier,
      supplier: order.supplier, lines: remainingOrderLines(order, bills),
    }]
  })
}

function PhysicalCount({ quantity }: { quantity?: string }) {
  return <>
    <div className="supply-fields">
      <Field name="accepted" label="Accepted quantity" initial={quantity}/>
      <Field name="damaged" label="Damaged quantity" initial="0"/>
    </div>
    <Field name="reason" label="Reason" placeholder="Required for damage or rejection" optional/>
  </>
}

function DeliveryReference({ reference }: { reference?: string }) {
  return <div className="supply-fields">
    <Field name="reference" label="Delivery reference" initial={reference}/>
    <Field name="date" label="Delivery date" date initial={today()}/>
    <Field name="lot" label="Lot"/>
    <Field name="expiry" label="Expiry" date optional/>
  </div>
}

export function DeliveryFields(context: Context) {
  const { book, intent } = context
  const [orderId, choose] = useState('')
  const [code, select] = useState(intent.code ?? '')
  const options = orders(context)
  const order = options.find(row => row.value === orderId)
  const items = order ? book.items.filter(item => order.lines.some(line => line.code === item.code)) : book.items
  const item = items.find(row => row.code === code)
  const line = order?.lines.find(row => row.code === code)
  return <>
    <div className="supply-fields">
      <Select name="orderId" label="Purchase order" selected={orderId} select={choose} choices={options} empty="Without a PO"/>
      <Supplier key={orderId} book={book} initial={order?.supplier} fixed={!!order}/>
    </div>
    <Select name="code" label="Material" selected={item?.code ?? ''} select={select} choices={itemChoices(items)}/>
    {item && line && <p>Outstanding on this order · {formatQuantity(fromLegacy(line.quantity, item.kind), item.kind)}</p>}
    <DeliveryReference reference={intent.reference}/>
    <Units item={item}/>
    <PhysicalCount quantity={intent.quantity}/>
  </>
}

export function SpecFields({ book, intent }: Context) {
  const [code, select] = useState(intent.code ?? '')
  const item = book.items.find(row => row.code === code)
  const [substitute, suggest] = useState('')
  const choices = book.items.filter(row => row.code !== code && row.kind === item?.kind)
  return <>
    <div className="supply-fields">
      <Select name="code" label="Material" selected={item?.code ?? ''} select={select} choices={itemChoices(book.items)}/>
      <Field name="effective" label="Effective date" date initial={today()}/>
      <Field name="grade" label="Grade"/>
      <Field name="condition" label="Condition"/>
    </div>
    <Units item={item}/>
    <SpecNumbers/>
    <div className="supply-fields">
      <Select name="substitute" label="Substitute" selected={substitute} select={suggest} empty="None"
        choices={itemChoices(choices)}/>
      <Field name="allergens" label="Allergens" optional/>
      <Field name="hsn" label="HSN" optional/>
      <Field name="taxBps" label="Tax (%)" decimal optional/>
    </div>
    <p>A substitute is a suggestion. Review the actual material before each receipt or issue.</p>
  </>
}

function SpecNumbers() {
  return <div className="supply-fields">
    <Field name="recoveryBps" label="Usable recovery (%)" decimal initial="100"/>
    <Field name="allowanceBps" label="Allowance (%)" decimal initial="0"/>
    <Field name="pack" label="Pack size"/>
    <Field name="reserve" label="Reserve" initial="0"/>
    <Field name="packPrice" label="Pack price" decimal placeholder="₹ per pack · optional" optional/>
  </div>
}
