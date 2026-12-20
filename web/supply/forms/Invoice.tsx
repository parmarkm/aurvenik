import { useRef, useState } from 'react'
import { deliveries, preferred, type Context } from './choices'
import { Field, Select, Supplier, today, Units } from './Fields'

type Line = {
  options: ReturnType<typeof deliveries>; initial: string; line: number; remove?: () => void
}

function Amounts() {
  return <div className="supply-fields">
    <Field name="base" label="Base amount" decimal/>
    <Field name="discount" label="Discount" decimal initial="0"/>
    <Field name="freight" label="Freight" decimal initial="0"/>
    <Field name="cgst" label="CGST" decimal initial="0"/>
    <Field name="sgst" label="SGST" decimal initial="0"/>
    <Field name="igst" label="IGST" decimal initial="0"/>
    <Field name="cess" label="Cess" decimal initial="0"/>
  </div>
}

function InvoiceLine({ options, initial, line, remove }: Line) {
  const [id, select] = useState(initial)
  const chosen = options.find(row => row.value === id)
  return <section className="workspace-card workspace-stack" aria-label={'Invoice line ' + line}>
    <div className="workspace-fields">
      <strong>Line {line}</strong>
      {remove && <button type="button" className="secondary" onClick={remove}>Remove line {line}</button>}
    </div>
    <Select name="receiptId" label="Unbilled delivery" choices={options} selected={id} select={select}/>
    {chosen && <p>{chosen.label} unbilled</p>}
    <Units item={chosen?.item}/>
    <Field name="quantity" label="Billed quantity"/>
    <Amounts/>
  </section>
}

function Lines({ options, initial }: Pick<Line, 'options' | 'initial'>) {
  const [keys, update] = useState([0])
  const next = useRef(1)
  return <>
    {keys.map((key, index) => <InvoiceLine key={key} options={options} line={index + 1} initial={key ? '' : initial}
      remove={keys.length === 1 ? undefined : () => update(keys.filter(k => k !== key))}/>)}
    <button type="button" className="secondary" onClick={() => update([...keys, next.current++])}
      disabled={keys.length >= Math.min(100, options.length)}>Add invoice line</button>
  </>
}

export function InvoiceFields(context: Context) {
  const options = deliveries(context, 'invoice')
  const first = preferred(options, context.intent)
  if (!options.length) return <p role="status">No unbilled deliveries at this site.</p>
  return <>
    <div className="supply-fields">
      <Supplier book={context.book} initial={first?.delivery.supplier}/>
      <Field name="invoiceNumber" label="Invoice number" initial={context.intent.invoiceNumber}/>
      <Field name="invoiceDate" label="Invoice date" date initial={today()}/>
      <Field name="gstin" label="Supplier GSTIN" optional/>
    </div>
    {context.intent.reference && !first && <p>Check the supplier and lot for delivery {context.intent.reference}.</p>}
    <p>Enter line amounts in ₹ before tax. Apply discounts and freight separately. Matching adds no stock.</p>
    <Lines options={options} initial={first?.value ?? ''}/>
    <Field name="reason" label="Reason" optional placeholder="Explain any difference from the expected amount"/>
  </>
}
