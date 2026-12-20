import { Choice, Field, stateOptions } from './Controls'
import { startDraft, type Fields } from './draft'
import { flows, siteChoices, activityChoices } from '../options'

export const buyers = {
  registered: 'Registered', address: 'Unregistered · address on invoice', 'no-address': 'Unregistered · no invoice address',
}

function switchTransaction({ draft, change }: Fields, flow: string) {
  if (flow === draft.flow || (flow !== 'sale' && flow !== 'purchase' && flow !== 'transfer')) return
  const { siteId, activity, date } = draft
  change({ ...startDraft({ flow }), siteId, activity, date })
}

function Context(props: Fields) {
  const { book, draft, change } = props
  const site = book.sites.find(s => s.id === draft.siteId)
  const sites = siteChoices(book.sites)
  const activities = activityChoices(site)
  return <div className="gst-facts">
    <Choice label="Transaction" options={flows} value={draft.flow}
      onChange={flow => switchTransaction(props, flow)}/>
    <Choice label="Site" options={sites} value={draft.siteId}
      onChange={siteId => change({ siteId, activity: '', destinationId: '', valuation: '',
        lines: draft.lines.map(line => ({ ...line, activity: 'default' })) })}/>
    <Choice label="Activity" options={activities} disabled={!site} value={draft.activity}
      onChange={activity => change({ activity })}/>
    <label className="workspace-label">Supply date
      <input className="workspace-control" type="date" required value={draft.date}
        onChange={e => change({ date: e.currentTarget.value })}/>
    </label>
    <Field label="Reference" value={draft.reference} limit={80} onChange={reference => change({ reference })}/>
  </div>
}

function Transfer({ book, draft, change }: Fields) {
  const others = book.sites.filter(s => s.id !== draft.siteId)
  const destinations = siteChoices(others)
  return <>
    <div className="gst-facts">
      <Choice label="Destination site" options={destinations} disabled={!draft.siteId}
        value={draft.destinationId} onChange={destinationId => change({ destinationId, valuation: '' })}/>
      <Field label="Valuation basis" required={false} value={draft.valuation} limit={250}
        onChange={valuation => change({ valuation })}/>
    </div>
    {others.length ? <p>Use the dispatch and receiving sites for goods delivered between premises.
      Different GSTINs require a valuation basis even if no payment changes hands.</p>
      : <p className="workspace-error">Record a second site and its registration in General first.</p>}
  </>
}

function Customer({ draft, change }: Fields) {
  return <>
    <Field label="Customer" value={draft.counterparty} required={false} limit={120}
      onChange={counterparty => change({ counterparty })}/>
    <Choice label="Buyer registration" options={buyers} value={draft.buyer}
      onChange={buyer => change({ buyer, recipientState: '' })}/>
    {draft.buyer !== 'no-address' && <Choice label="Recipient state" options={stateOptions}
      disabled={!draft.buyer} value={draft.recipientState} onChange={recipientState => change({ recipientState })}/>}
  </>
}

function Parties(props: Fields) {
  const { draft, change } = props
  if (draft.flow === 'transfer') return <Transfer {...props}/>
  return <>
    <div className="gst-facts">
      {draft.flow === 'sale' ? <Customer {...props}/> : <>
        <Field label="Supplier" value={draft.counterparty} limit={120} onChange={counterparty => change({ counterparty })}/>
        <Choice label="Supplier state" options={stateOptions} value={draft.supplierState}
          onChange={supplierState => change({ supplierState })}/>
      </>}
    </div>
    {draft.flow === 'sale' && <p>Customer name is optional. For an unregistered buyer use the address shown on the invoice.</p>}
  </>
}

export function Facts(props: Fields) {
  return <section className="workspace-card workspace-stack">
    <h2>Check tax</h2>
    <p>Use practice details for ordinary domestic supplies with separately priced lines. Check each rule’s conditions.
      Review imports, exports, SEZ, mixed or composite supplies and bill-to/ship-to arrangements separately.</p>
    <p>Changing transaction type clears the reference, parties and line amounts. Only the site, activity and date carry over.</p>
    <Context {...props}/>
    <Parties {...props}/>
  </section>
}
