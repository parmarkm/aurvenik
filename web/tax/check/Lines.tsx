import { useId } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Choice, Field, stateOptions } from './Controls'
import { components, draftLine, parts, type Fields, type Line } from './draft'
import { activityChoices, supplies } from '../options'

type Row = { line: Line; n: number; patch: (change: Partial<Line>) => void }

function Supply({ line, n, patch }: Row) {
  return <>
    <Choice label={'Supply ' + n} options={supplies} value={line.supply}
      onChange={supply => patch({ supply, place: '', placeState: '' })}/>
    <Field decimal label={'Discount ' + n + ' (₹)'} value={line.discount} onChange={discount => patch({ discount })}/>
    <Choice label={'Pricing ' + n} options={{ exclusive: 'Before tax', inclusive: 'Tax included' }}
      value={line.pricing} onChange={pricing => patch({ pricing })}/>
    {line.supply === 'goods' && <Choice label={'Place basis ' + n} options={{
      delivery: 'Delivery with movement', handover: 'Handover without movement',
    }} value={line.place} onChange={place => patch({ place })}/>}
    <Choice label={'Place state ' + n} options={stateOptions} value={line.placeState}
      onChange={placeState => patch({ placeState })}/>
  </>
}

function InvoiceTax({ line, n, patch }: Row) {
  return <div className="gst-invoice">
    <h3>Supplier tax · line {n}</h3>
    <p>Copy each amount from the invoice. Enter 0 for any component the supplier did not charge.</p>
    <div className="gst-facts">
      {parts.map(key => <Field key={key} decimal label={components[key] + ' ' + n + ' (₹)'} value={line.actual[key]}
        onChange={value => patch({ actual: { ...line.actual, [key]: value } })}/>)}
    </div>
  </div>
}

type LineProps = Row & { activities: Record<string, string>; flow: string; list: string; remove?: () => void }

function ItemLine(props: LineProps) {
  const { line, n, patch, flow, list, remove } = props
  return <section className="gst-line workspace-stack" aria-label={'Line ' + n}>
    <div className="gst-line-title"><h3>Line {n}</h3>
      {remove && <button type="button" className="secondary" onClick={remove} aria-label={'Remove line ' + n}>
        <Trash2 size={15}/> Remove
      </button>}
    </div>
    <div className="gst-facts">
      <Field label={'Item ' + n} list={list} limit={100} value={line.item} onChange={item => patch({ item })}/>
      <Field decimal label={'Amount ' + n + ' (₹)'} value={line.amount} onChange={amount => patch({ amount })}/>
      {flow === 'sale' && <Choice label={'Activity ' + n} options={props.activities} value={line.activity}
        onChange={activity => patch({ activity })}/>}
      {flow !== 'transfer' && <Supply {...props}/>}
    </div>
    {flow === 'purchase' && <InvoiceTax {...props}/>}
  </section>
}

function ItemOptions({ draft, book, id }: Fields & { id: string }) {
  const items = book.rules.filter(({ rule }) => rule.flow === draft.flow &&
    (draft.flow === 'sale' || rule.activity === draft.activity) && rule.siteId === draft.siteId).map(({ rule }) => rule.item)
  return <datalist id={id}>{Array.from(new Set(items), name => <option key={name} value={name}/>)}</datalist>
}

export function Lines(props: Fields) {
  const { lines, flow } = props.draft
  const site = props.book.sites.find(row => row.id === props.draft.siteId)
  const activities = { default: 'Use document activity', ...activityChoices(site) }
  const list = useId()
  function patch(i: number, value: Partial<Line>) {
    props.change({ lines: lines.map((item, j) => i === j ? { ...item, ...value } : item) })
  }
  return <section className="workspace-card workspace-stack">
    <h2>Document lines</h2>
    <p>{flow === 'transfer' ? 'Enter each goods line at its full value before tax and without a discount.' :
      'Enter the full line amount before discount. Choose where delivery ended, goods changed hands or service took place.'}</p>
    <ItemOptions {...props} id={list}/>
    {lines.map((line, i) => <ItemLine key={i} activities={activities} list={list} flow={flow} line={line} n={i + 1} patch={value => patch(i, value)}
      remove={lines.length > 1 ? () => props.change({ lines: lines.filter((_, j) => j !== i) }) : undefined}/>)}
    {lines.length < 30 && <button type="button" className="secondary gst-add-line"
      onClick={() => props.change({ lines: [...lines, draftLine()] })}><Plus size={16}/> Add line</button>}
  </section>
}
