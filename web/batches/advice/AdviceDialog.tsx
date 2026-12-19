import { RefreshCw } from 'lucide-react'
import type { AdviceBook, AdviceRow } from '../../../shared/advice/types'
import { Modal } from '../../Modal'
import { businessDate, time } from '../../format'
import { Decision } from './Decision'
import { Products } from './Products'
import { choice } from './projection'
import { useAdvice } from './useAdvice'
import './advice.css'

type Props = {
  initialId?: string; product?: string; target?: number; history?: boolean; enabled: boolean; close: () => void; openRecipes?: () => void
  draft: (row: AdviceRow, book: AdviceBook) => void
}
type View = ReturnType<typeof useAdvice>

function Snapshot({ book, failed, loading, refresh, scenario, calculate }: View) {
  return <div className="advice-snapshot">
    <p role="status">{loading ? 'Checking sales and stock…' :
      book && <>{businessDate(book.today)} · {time(book.asOf)} IST
        <span>{failed ? 'Last available' : 'Updates every minute'}</span></>}</p>
    <button className="secondary" aria-label="Refresh advice" onClick={refresh} disabled={loading}>
      <RefreshCw size={16} className={loading ? 'animate-spin' : ''}/>{failed ? 'Retry' : 'Refresh'}
    </button>
    {failed && <p className="workspace-error" role="alert">Couldn’t update sales and stock. Refresh before planning.</p>}
    {failed && scenario && <button className="secondary" onClick={() => calculate()}>Clear target and refresh</button>}
  </div>
}

function Content({ state, props }: { state: View; props: Props }) {
  const { book, row, scenario, loading, failed, calculate, choose } = state
  if (!book) return null
  if (!book.rows.length) return <p>No active bakery or made-to-order products. Check Menu items.</p>
  return <div className="advice-columns">
    <Products items={book.rows.map(choice)} selected={row?.productId ?? ''} choose={choose}/>
    {row ? <Decision key={JSON.stringify([row.productId, scenario?.target])}
      book={book} row={row} scenario={scenario} history={props.history} enabled={props.enabled} busy={loading || !!failed}
      calculate={calculate} draft={() => props.draft(row, book)} openRecipes={props.openRecipes}/>
      : <p role="alert" className="workspace-error">Couldn’t match that product. Choose a product to review.</p>}
  </div>
}

export function AdviceDialog(props: Props) {
  const state = useAdvice(props.product, props.target, props.initialId)
  return <Modal title="Production advice" close={props.close}>
    <div className="production-advice">
      <Snapshot {...state}/>
      <Content state={state} props={props}/>
    </div>
  </Modal>
}
