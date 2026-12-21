import { inr } from '../rupee'
import { Input } from './fields'
import { stamp, type Scope } from './navigation'

type Selection = Pick<Scope, 'open' | 'view'>

function Unbilled({ view, open }: Selection) {
  return <section className="workspace-stack workspace-card">
    <h2>Unbilled receipts</h2>
    <p>Today in India · {view.today}. Only eligible cash sales appear here.</p>
    {!view.unbilled.length && <p>No unbilled receipts today.</p>}
    <ul className="books-list">{view.unbilled.map(receipt =>
      <li key={receipt.number}>
        <div><strong>Receipt #{receipt.number} · {inr(receipt.total)}</strong><p>{stamp(receipt.createdAt)}</p></div>
        <button type="button" className="secondary" onClick={() => open({ action: 'receipt', receipt: receipt.number })}>
          Review receipt #{receipt.number}
        </button>
      </li>
    )}</ul>
  </section>
}

export function Receipt({ open, view, cancel }: Selection & { cancel: () => void }) {
  return <>
    <form className="workspace-card workspace-stack" onSubmit={event => {
      event.preventDefault()
      const receipt = Number(new FormData(event.currentTarget).get('receipt'))
      open({ action: 'receipt', receipt })
    }}>
      <h2>Bill a receipt</h2>
      <p>Type a number or choose a receipt below. Its prices, quantities and payment stay unchanged.</p>
      <Input name="receipt" label="Receipt number" type="number" min={1} max={2147483647}/>
      <div className="books-actions">
        <button className="secondary" type="button" onClick={cancel}>Cancel</button>
        <button className="primary" type="submit">Load receipt</button>
      </div>
    </form>
    <Unbilled {...{ view, open }}/>
  </>
}
