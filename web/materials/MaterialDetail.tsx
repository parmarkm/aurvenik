import { useDuty } from '../StaffGate'
import { useEffect, useRef } from 'react'
import { ArrowLeft, Settings2 } from 'lucide-react'
import type { InventoryView } from '../../shared/inventory'
import type { MaterialItem } from '../../shared/materialCatalog'
import { Balance } from './MaterialBalances'
import { MaterialHistory } from './MaterialHistory'
import { materialQuantity, sameMaterial, type OpenDraft } from './stockAction'
import type { StockRow, StockLot } from './stockBook'
import { StockLots } from './StockLots'
import { MaterialTracePanel } from './trace/MaterialTracePanel'
import type { Workspace } from './useStockWorkspace'

type Props = { view: InventoryView; row: StockRow; lots: StockLot[]; nav: Workspace; open: OpenDraft }

function Description({ item }: { item: MaterialItem }) {
  const { code, category, gtin, hsn, ifct, ins, reorderLevel, kind } = item
  const codes = [gtin && 'GTIN ' + gtin, hsn && 'HSN ' + hsn, ifct && 'IFCT ' + ifct, ins && 'INS ' + ins]
  return <div>
    <h2>{item.name}</h2>
    <p>{code} · {category} · {kind === 'ingredient' ? 'Ingredient' : 'Packaging'}</p>
    {codes.some(Boolean) && <p>{codes.filter(Boolean).join(' · ')}</p>}
    {reorderLevel !== undefined && <p>Reorder at {materialQuantity(reorderLevel, kind)} or less</p>}
  </div>
}

function Actions({ item, nav }: { item: MaterialItem; nav: Workspace }) {
  const canReceive = useDuty('materialReceipt')
  return <div className="material-tools">
    <button className="secondary" onClick={() => nav.edit({ item })}><Settings2 size={16}/>Edit material</button>
    <button className="secondary" onClick={() => nav.alerts({ filter: 'all', item: item.code })}>Stock forecast</button>
    <button className="secondary" onClick={() => nav.prices({ item: item.code })}>Price movement</button>
    {canReceive && <button className="secondary" onClick={() => nav.delivery.open(item)}>Quick receipt</button>}
    <button className="secondary" onClick={() => nav.startIssue(item)}>Issue stock</button>
    {canReceive && <button className="primary" onClick={() => nav.go('bills', { action: 'new', item: item.code })}>
      New purchase bill
    </button>}
  </div>
}

export function MaterialDetail({ row, lots, view, nav, open }: Props) {
  const canReceive = useDuty('materialReceipt')
  const { item, balance } = row
  const back = useRef<HTMLButtonElement>(null)
  useEffect(() => { back.current?.focus() }, [item.code])
  const reviews = view.reviews.filter(report => sameMaterial(report, item))
  const movements = view.movements.filter(entry => sameMaterial(entry, item))
  const received = lots.filter(lot => lot.line.code === item.code)
  return <>
    <button ref={back} className="stock-link" onClick={() => nav.go('stock')}><ArrowLeft size={16}/>Back to materials</button>
    <section className="workspace-card workspace-stack">
      <div className="material-line"><Description item={item}/><Actions item={item} nav={nav}/></div>
      {balance ? <Balance row={balance} open={open} waiting={reviews.some(r => r.status === 'pending')}/> :
        <p>No stock recorded yet.{canReceive && ' Add a purchase bill or a quick receipt.'}</p>}
    </section>
    <StockLots lots={received} row={row} siteQuantity={view.lots?.filter(lot => lot.code === item.code)
      .reduce((total, lot) => total + lot.remaining, 0)}/>
    <section className="workspace-card"><MaterialTracePanel item={item} key={item.code + view.revision}/></section>
    <section className="workspace-card"><h3>Material history</h3>
      <MaterialHistory view={{ ...view, reviews, movements }} lots={received}/>
    </section>
  </>
}
