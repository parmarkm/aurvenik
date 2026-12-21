import { useState, type FormEvent } from 'react'
import type { ClosingRecord, ClosingView } from '../../shared/closing'
import { signClosing, submitClosing } from '../api'
import { businessDate, money, time } from '../format'
import { useStaff } from '../StaffGate'
import { CloseCounts, completeCounts } from './CloseCounts'
import { LateSales } from './CloseRecords'
import type { CloseView } from './useCloseView'

function CloseSummary({ data, cash }: { data: ClosingView; cash?: number }) {
  const { preview } = data
  return <>
    <p>Trading day {preview.day} · {preview.endCutoff
      ? `${preview.cutoff} to ${preview.endCutoff} IST the next day`
      : `Cutoff ${preview.cutoff} IST`}</p>
    <p>Expected cash {money(preview.cash)} from {preview.orders} paid {preview.orders === 1 ? 'order' : 'orders'}.</p>
    {preview.creditOrders && <p>On account · {preview.creditOrders} excluded from cash.</p>}
    {cash !== undefined && <p>Cash difference {money(cash - preview.cash)}</p>}
  </>
}

function submissionBlock({ accounts, preview }: ClosingView, username?: string) {
  if (!username) return 'Sign in to submit a night close.'
  if (accounts.length < 2) return 'Night close needs two active accounts with counter access. Choose Owner, Café or Barista in Workspaces → Staff.'
  if (!accounts.includes(preview.secondSigner)) return 'The owner must choose a second signer in Close settings.'
  if (preview.secondSigner === username) return 'You are the designated signer. Another person with counter access must submit the counts first.'
}

type Entry = CloseView & { data: ClosingView }

function useSubmit({ data, draft, history, busy, setBusy }: Entry) {
  const { id, counts, cash } = draft
  const [error, setError] = useState('')
  const { preview } = data
  async function submit(event: FormEvent) {
    event.preventDefault()
    const complete = completeCounts(preview.stock, counts)
    if (!complete || cash === '' || busy) return
    setBusy(true)
    setError('')
    try {
      await submitClosing({
        id, day: preview.day, version: preview.version, cash: Math.round(Number(cash) * 100), counts: complete,
        replaces: data.record?.input.id,
      })
      history(preview.day)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not submit the close.')
    } finally { setBusy(false) }
  }
  return { error, submit }
}

export function CloseEntry(view: Entry) {
  const { data, draft, busy } = view
  const { cash, counts, count, stale, setCash } = draft
  const { error, submit } = useSubmit(view)
  const blocked = submissionBlock(data, useStaff().user?.username)
  return <form className="workspace-card workspace-stack" onSubmit={submit}>
    {blocked && <p className="workspace-status">{blocked}</p>}
    {stale && <p className="workspace-error" role="alert">Stock, sales or settings changed. Recount before submitting.</p>}
    <CloseSummary data={data} cash={cash === '' ? undefined : Math.round(Number(cash) * 100)}/>
    <p>Count all physical stock, including reserved, expired and damaged items awaiting disposal. Submitting a shortage puts those units on hold.</p>
    <fieldset className="workspace-stack" disabled={busy || !!(data.recount && blocked)}>
      <CloseCounts stock={data.preview.stock} counts={counts} change={count}/>
      <label className="workspace-label">Counted cash (₹)<input className="workspace-control" required type="number" min="0" max="1000000" step="0.01" value={cash}
        onChange={event => setCash(event.target.value)}/></label>
      <button className="primary" disabled={!!blocked}>{data.recount ? 'Submit recount' : 'Submit for second sign-off'}</button>
    </fieldset>
    {error && <p className="workspace-error" role="alert">{error}</p>}
  </form>
}

function useSign(record: ClosingRecord, reload: () => void, setBusy: (flag: boolean) => void) {
  const [error, setError] = useState('')
  async function sign() {
    setBusy(true)
    setError('')
    try {
      await signClosing(record.input.day, record.input.id)
      reload()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign the close.')
    } finally { setBusy(false) }
  }
  return { error, sign }
}

export function SubmittedClose({ data, reload, busy, setBusy }: Entry & { data: { record: ClosingRecord } }) {
  const { record } = data
  const { error, sign } = useSign(record, reload, setBusy)
  const staff = useStaff().user
  return <section className="workspace-card workspace-stack">
    <CloseSummary data={data} cash={record.input.cash}/>
    <LateSales sales={record.lateSales}/>
    <CloseCounts stock={record.preview.stock} counts={record.input.counts}/>
    <p>Counted cash {money(record.input.cash)} · Submitted by {record.submittedBy} · {businessDate(record.submittedAt)} · {time(record.submittedAt)} IST</p>
    {record.signature ? <p className="workspace-status" role="status">Signed by {record.signature.by} · {businessDate(record.signature.at)} · {time(record.signature.at)} IST</p> : <>
      <p className="workspace-status" role="status">Awaiting second sign-off from {record.preview.secondSigner}</p>
      {staff?.username === record.preview.secondSigner && <button className="primary" onClick={sign} disabled={busy}>Sign off close</button>}
    </>}
    {error && <p className="workspace-error" role="alert">{error}</p>}
  </section>
}
