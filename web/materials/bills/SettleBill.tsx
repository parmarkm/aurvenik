import { useState } from 'react'
import type { MaterialSettlement } from '../../../shared/materialSettlement'
import { Modal } from '../../Modal'
import { usePosting } from './usePosting'
import { invoiceDay } from './billDraft'
import { SettlementEditor } from './SettlementEditor'
import { Projection, SettlementRecord } from './SettlementRecord'
import { startSettlement, titles, type Action, type Context } from './settlementDraft'
import { pendingSettlement, postSettlement } from './settlementRecovery'

type Props = Context & { action: Action; back: () => void; saved: (entry: MaterialSettlement) => void }

export function SettleBill(props: Props) {
  const { account, action, back, saved } = props
  const { busy, error, pending, submit, reset } = usePosting({
    saved, restore: pendingSettlement, post: postSettlement,
    unconfirmed: 'Save unconfirmed. Retry with the original reference before recording another entry.',
  })
  const [input, check] = useState(pending)
  const today = invoiceDay(Date.now())
  const [draft, edit] = useState(() => startSettlement(props, action, today, pending))
  const label = titles[action].toLowerCase()
  if (!input) return <Modal key="entry" title={'Record ' + label} close={back}>
    <SettlementEditor {...props} today={today} draft={draft} edit={edit} check={check} cancel={back}/>
  </Modal>
  return <Modal key="review" title={'Review ' + label} close={busy ? undefined : back}>
    <SettlementRecord bill={account.bill} entry={input}/>
    {pending ? <p>Retry the original entry to verify whether it was recorded.</p> : <Projection account={account} input={input}/>}
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <div className="actions">
      {!pending && <button className="secondary" disabled={busy} onClick={() => { reset(); check(undefined) }}>Edit</button>}
      <button className="primary" disabled={busy} onClick={() => void submit(input)}>
        {busy ? 'Recording…' : pending ? 'Retry settlement' : 'Confirm ' + label}
      </button>
    </div>
  </Modal>
}
