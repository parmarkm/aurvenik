import { useId, useState } from 'react'
import { applicableSpec, parseQuantity, supplyPick, type SupplySpec } from '../../shared/supply'
import type { SupplyIntent } from '../../shared/supplyPrompt'
import { Modal } from '../Modal'
import { Defaults } from './Facts'
import { Figures, price } from './Figures'
import { today } from './forms'
import type { View } from './model'

function estimate(view: View, spec: SupplySpec, prepared: number) {
  const quantity = (amount: number) => view.quantity(spec.code, amount)
  const available = view.lots.filter(lot => lot.code === spec.code && !lot.expired)
    .reduce((total, lot) => total + lot.available, 0)
  try {
    const pick = supplyPick(spec, prepared, available)
    return <Figures values={{
      Prepared: quantity(prepared), 'Gross pick': quantity(pick.gross), 'Extra allowance': quantity(pick.allowance),
      'With reserve': quantity(pick.required), 'Available now': quantity(available),
      Shortfall: quantity(Math.max(0, pick.required - available)), Packs: pick.packs,
      'To buy': quantity(pick.buy), Estimate: pick.cost !== undefined ? price(pick.cost) : 'Price unknown',
    }}/>
  } catch {
    return <p role="alert" className="workspace-error">Estimate exceeds the supported range. Check the quantity and pack price.</p>
  }
}

type Props = { view: View; intent: SupplyIntent; close: () => void }

function Result({ view, code, quantity, date }: { view: View; code: string; quantity: string; date: string }) {
  const item = view.items.get(code)
  if (!item) return <p>Enter an existing material code.</p>
  const entry = applicableSpec(view.entries, view.siteId, code, date)
  if (entry?.change.action !== 'spec') return <p>Set purchase defaults for {item.name} on or before this date.</p>
  const prepared = parseQuantity(quantity, item.kind)
  return <>
    <strong>{item.name} · {item.code}</strong>
    <Defaults view={view} spec={entry.change}/>
    {prepared ? estimate(view, entry.change, prepared)
      : <p>Enter a positive quantity in {item.kind === 'ingredient' ? 'kg, g or mg' : 'whole packaging units'}.</p>}
  </>
}

export function Estimate({ view, intent, close }: Props) {
  const choices = useId()
  const [code, choose] = useState(intent.code ?? '')
  const [quantity, set] = useState(intent.quantity ?? '')
  const [date, onDate] = useState(today)
  return <Modal title="Estimate purchase" close={close}>
    <div className="supply-workspace workspace-stack">
      <p>{view.site?.code} · Use dated purchase defaults and currently available lots at this site only.</p>
      <div className="supply-fields">
        <label className="workspace-label">Material code<input className="workspace-control" value={code}
          list={choices} onChange={e => choose(e.target.value)}/></label>
        <datalist id={choices}>{view.book.items.map(row => <option key={row.code} value={row.code}>{row.name}</option>)}</datalist>
        <label className="workspace-label">Prepared quantity<input className="workspace-control" value={quantity}
          placeholder="111 g" onChange={e => set(e.target.value)}/></label>
        <label className="workspace-label">Date<input type="date" className="workspace-control" value={date}
          onChange={e => onDate(e.target.value)}/></label>
      </div>
      <div aria-live="polite" className="workspace-stack">
        <Result view={view} code={code.trim().toUpperCase()} quantity={quantity} date={date}/>
      </div>
      <button className="secondary" onClick={close}>Close estimate</button>
    </div>
  </Modal>
}
