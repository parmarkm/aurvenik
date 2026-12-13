import { useState } from 'react'
import { Printer } from 'lucide-react'
import type { Close } from '../Modal'

type Props = { invoice: boolean; toggle: () => void; close: Close; paid?: boolean }
type State = 'ready' | 'loading' | 'missing' | 'error'

async function printDocument(element: HTMLElement, omitLogo: boolean): Promise<State> {
  const image = element.querySelector<HTMLImageElement>('[data-print-invoice] img, [data-print-ticket] img')
  if (image && !omitLogo) {
    try { await image.decode() } catch { return 'missing' }
  }
  await document.fonts.ready
  if (element.isConnected) window.print()
  return omitLogo ? 'missing' : 'ready'
}

function usePrint() {
  const [state, change] = useState<State>('ready')
  async function print(button: HTMLButtonElement) {
    if (state !== 'missing') change('loading')
    const modal = button.closest<HTMLElement>('.modal')!
    try {
      change(await printDocument(modal, state === 'missing'))
    } catch {
      change('error')
    }
  }
  return { state, print, reset: () => change('ready') }
}

export function PrintActions({ invoice, toggle, close, paid }: Props) {
  const { state, print, reset } = usePrint()
  const busy = state === 'loading'
  const missing = state === 'missing'
  return <div className="actions receipt-actions" data-omit-logo={missing || undefined}>
    {missing && <p role="alert">The logo could not load. Print without it or reopen the sale to retry.</p>}
    {state === 'error' && <p role="alert">Could not open printing. Check your printer and try again.</p>}
    <button className="change-document" disabled={busy} onClick={() => { reset(); toggle() }}>
      {invoice ? 'View receipt' : 'View invoice'}
    </button>
    <button className="secondary" disabled={busy} onClick={event => print(event.currentTarget)}>
      <Printer size={18}/>{missing ? 'Print without logo' : invoice ? 'Print invoice' : 'Print receipt'}
    </button>
    <button className="primary" onClick={close}>{paid ? 'New order' : 'Done'}</button>
  </div>
}
