import type { OutletReceiptInput } from '../../shared/batches'
import { pieceCode } from '../../shared/transfer'
import { time } from '../format'
import type { MovementDraft } from './movementDraft'

type Props = { state: MovementDraft; disabled: boolean; pending?: OutletReceiptInput; label: string; dispatch?: boolean }

function TrackingMode({ state, disabled }: Props) {
  return <div role="group" aria-label="Transfer tracking" className="batch-sections">
    <button type="button" disabled={disabled} aria-pressed={!state.allowed} onClick={() => state.mode(false)}>Bulk quantity</button>
    <button type="button" disabled={disabled} aria-pressed={!!state.allowed} onClick={() => state.mode(true)}>Individual pieces</button>
  </div>
}

function ChooseDispatch({ state: { open, row, select }, disabled }: Props) {
  return <label>Original dispatch
    <select className="workspace-control" disabled={disabled} value={row?.ordinal ?? 0}
      onChange={event => select(+event.target.value)}>
      {!row && <option value="0" disabled>Choose the delivery</option>}
      {open.map(({ ordinal, send, remaining }) => <option key={send.operationId} value={ordinal}>
        #{ordinal} · {time(send.dispatchedAt)} · {remaining} of {send.quantity} left{send.pieces && ' · Pieces'}
      </option>)}
    </select>
  </label>
}

function PieceInput({ state, disabled, dispatch }: Props) {
  const { allowed = [], text, write, number, limit, input, issue } = state
  const invalid = issue ?? (input.quantity > limit ? 'Only ' + limit + ' available.' : undefined)
  const example = allowed[0] && pieceCode(number, allowed[0])
  return <div className="transfer-pieces">
    <label>{dispatch ? 'Pieces to send' : 'Pieces counted'}
      <input className="workspace-control" maxLength={15984} placeholder={'1, 2 or scan ' + example} disabled={disabled}
        value={text} onChange={event => write(event.target.value)} onKeyDown={event => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          if (!invalid && text && !text.trim().endsWith(',')) write(text.trim() + ', ')
        }}/>
    </label>
    <p>Enter piece numbers separated by commas, or scan each label with Enter.</p>
    <p>{dispatch ? 'Unused numbers' : 'Awaiting receipt'} · {allowed.slice(0, 15).join(', ')}{allowed.length > 15 && '…'}</p>
    {invalid ? <p role="alert">{invalid}</p> : <strong aria-live="polite">{input.quantity} selected · {limit} available</strong>}
  </div>
}

export function TransferFields(props: Props) {
  const { state, pending, disabled, label, dispatch } = props
  if (pending) return <p className="batch-note">{label} · {pending.quantity}
    {pending.pieces && ' · Pieces ' + pending.pieces.join(', ')}</p>
  if (!dispatch && !state.open.length) return null
  return <>
    {dispatch ? <TrackingMode {...props}/> : <ChooseDispatch {...props}/>}
    {state.allowed ? <PieceInput {...props}/> : <label>{label}
      <input type="number" required min="1" max={state.limit} disabled={disabled || !state.limit} value={state.units}
        onChange={event => state.set(event.target.value)}/>
    </label>}
  </>
}
