import { useEffect, useState } from 'react'
import type { SandboxUpiView } from '../../shared/upiSandbox'
import { time } from '../format'
import { Modal } from '../Modal'
import { inr } from '../rupee'
import type { SandboxPayment } from './usePayment'

function Qr({ id }: { id: string }) {
  const [image, set] = useState('')
  const [error, explain] = useState(false)
  const address = new URL('/', window.location.origin)
  address.searchParams.set('sandbox-upi', id)
  const link = address.href
  useEffect(() => {
    let active = true
    import('qrcode').then(({ default: qr }) => qr.toDataURL(link, { width: 228, margin: 4, errorCorrectionLevel: 'M' }))
      .then(value => { if (active) set(value) })
      .catch(() => { if (active) explain(true) })
    return () => { active = false }
  }, [link])
  return <div className="workspace-stack">
    {image && <img width={228} height={228} src={image} alt="Sandbox UPI QR for this bill"/>}
    {error && <p role="alert">Could not draw the QR. Open the same reference using the link below.</p>}
    <a className="secondary" href={link} target="_blank" rel="noreferrer">Open Owner sandbox test</a>
  </div>
}

function Status({ value }: { value: SandboxUpiView }) {
  const status = {
    pending: 'Awaiting sandbox payment', confirmed: 'Sandbox payment verified', failed: 'Sandbox payment failed',
    expired: 'Sandbox QR expired', cancelled: 'Sandbox payment cancelled',
  }[value.status]
  return <div className="workspace-stack">
    <strong>{inr(value.amount)}</strong>
    <p role="status">{status}</p>
    {value.status === 'pending' && <>
      <p>Reference {value.id.slice(0, 8)} · Expires {time(value.expiresAt)} IST</p>
      <Qr id={value.id}/>
    </>}
  </div>
}

export function SandboxPaymentPanel({ payment, close }: { payment: SandboxPayment; close: () => void }) {
  const state = payment.view?.status
  function leave() { payment.leave(); close() }
  return <Modal title="Sandbox UPI payment" close={payment.busy ? undefined : leave}>
    <p>Practice payment. Use the test link in a separate Owner session to simulate its outcome.</p>
    {payment.view && <Status value={payment.view}/>}
    {payment.error && <p role="alert">{payment.error}
      {state === 'confirmed' && <> Keep reference {payment.view?.id}. Reconcile this payment with the Owner before proceeding. Do not collect again.</>}
    </p>}
    {payment.busy && <p role="status">Checking sandbox payment…</p>}
    <div className="actions">
      {!state && <button className="secondary" onClick={payment.retryStart} disabled={payment.busy}>Retry QR request</button>}
      {state === 'pending' && <>
        <button className="primary" onClick={payment.refresh} disabled={payment.busy}>Check UPI status</button>
        <button className="secondary" onClick={payment.cancelAttempt} disabled={payment.busy}>Cancel sandbox payment</button>
      </>}
      {state === 'confirmed' && <button className="primary" onClick={payment.settle} disabled={payment.busy}>Finish UPI checkout</button>}
      <button className="secondary" onClick={leave} disabled={payment.busy}>Back to counter</button>
    </div>
  </Modal>
}
