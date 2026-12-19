import { useState } from 'react'
import { money } from '../../format'
import { Plus } from 'lucide-react'
import type { AdviceBook, AdviceRow, Scenario } from '../../../shared/advice/types'
import { Goal, useGoal } from './Goal'
import { canDraft } from './projection'
import { Priorities } from './Priorities'
import { Evidence } from './Evidence'
import { Materials } from './Materials'
import { ForecastAccuracy } from './Learning'

type Props = {
  row: AdviceRow; book: AdviceBook; scenario?: Scenario; enabled: boolean; busy: boolean
  history?: boolean
  calculate: (target?: number) => void; draft: () => void; openRecipes?: () => void
}
type HeadingProps = Pick<Props, 'draft' | 'openRecipes' | 'row' | 'busy'>

function Heading({ row, draft, openRecipes, busy }: HeadingProps) {
  const bakery = row.mode === 'batch'
  return <div className="advice-title">
    <div>
      <p>{bakery ? 'Bakery batch' : 'Café · Made to order'} · {row.demand.confidence} confidence</p>
      <h3>{row.name}</h3>
    </div>
    {canDraft(row) && <button className="primary" disabled={busy} onClick={draft}><Plus size={17}/>Draft batch</button>}
    {!row.yieldUnits && openRecipes && <button className="secondary" onClick={openRecipes}>Open Recipes</button>}
  </div>
}

function BakeryNote({ row }: { row: AdviceRow }) {
  if (!row.quantity || !row.yieldUnits) return <p>No new batch suggested.</p>
  const mixes = row.quantity / row.yieldUnits
  return <p>{mixes} × {row.yieldUnits} = {row.quantity} {row.quantity === 1 ? 'unit' : 'units'} in full recipes.
    {' '}{canDraft(row) ? 'Draft ' + row.canMake + ' for review.' : 'Check supplies before drafting.'}
    {canDraft(row) && row.draftCost !== undefined && <> Estimated draft materials · {money(row.draftCost)}</>}</p>
}

function Summary({ row }: { row: AdviceRow }) {
  const bakery = row.mode === 'batch'
  return <div className="advice-summary">
    <dl>
      <div><dt>Forecast</dt><dd>{row.demand.expected}</dd></div>
      <div><dt>Sold today</dt><dd>{row.demand.soldToday}</dd></div>
      <div><dt>Still needed</dt><dd>{row.gap}</dd></div>
      <div><dt>{bakery ? 'Can bake' : 'Can serve'}</dt><dd>{row.yieldUnits ? row.canMake : '—'}</dd></div>
    </dl>
    {!row.yieldUnits ? <p>Set a recipe and yield to check materials.</p> : bakery ?
      <BakeryNote row={row}/> :
      <p>Prepare each serving on demand. Ingredients are deducted at payment.</p>}
  </div>
}

export function Decision(props: Props) {
  const { row, scenario, book, calculate, busy, enabled } = props
  const goal = useGoal(row.target)
  const [stale, reject] = useState<AdviceBook>()
  const blocked = busy || goal.changed || stale === book
  return <section className="advice-detail" aria-label={row.name + ' production advice'}>
    <Heading {...props} busy={blocked}/>
    {props.history && <ForecastAccuracy row={row} expanded/>}
    <Summary row={row}/>
    <Goal {...goal} adjusted={!!scenario} calculate={calculate} busy={busy}/>
    {row.mode === 'batch' && row.quantity > 999 && <p>Plans support up to 999 units each. Review again after each batch.</p>}
    <Materials row={row}/>
    <Evidence row={row}/>
    {!props.history && <ForecastAccuracy row={row}/>}
    <Priorities key={book.revision} row={row} book={book} scenario={scenario} enabled={enabled}
      rejectStale={() => reject(book)} blocked={blocked}/>
  </section>
}
