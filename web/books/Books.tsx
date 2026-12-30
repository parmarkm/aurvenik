import { billReviewPrompt } from '../../shared/readinessPrompt'
import { demandDraftPrompt } from '../../shared/demandDrafts'
import { DemandDrafts, type DraftIntent } from '../demandDrafts/DemandDrafts'
import { Suspense, useContext, useLayoutEffect, useRef, useState } from 'react'
import { PromptRoute } from '../PromptRoute'
import { TaxWorkspace, type CartLine } from '../tax/TaxWorkspace'
import { taxPrompt, type TaxIntent } from '../../shared/taxPrompt'
import { payablePrompt, type PayableIntent } from '../../shared/payablePrompt'
import type { BookEntry } from '../../shared/books'
import { BookOpenCheck, RefreshCw } from 'lucide-react'
import { Chart } from './Chart'
import { Entries, History } from './Entries'
import { Review } from './Review'
import { TrialBalance } from './TrialBalance'
import { Periods } from './Periods'
import { useBooks, isDraft, type Editor, type Guards } from './useBooks'
import './books.css'

import { billingPrompt, type BillingIntent } from '../../shared/billingPrompt'
import { Billing } from '../billing'
import { Payables } from '../payables'

type Links = { billing: () => void; tax: () => void; payables: () => void; drafts: () => void }
type LedgerProps = Links & { editor: Editor }

function Page({ editor: e, ...links }: LedgerProps) {
  if (e.error) return <section className="workspace-card books-row">
    <p role="alert">Unable to read the books.</p>
    <button className="secondary" onClick={() => e.reload()}>Retry</button>
  </section>
  if (!e.books) return <p role="status">Loading books…</p>
  if (!e.books.company) return <p className="workspace-card">Record the legal company in General first.</p>
  if (isDraft(e.view)) return <Review editor={e}/>
  return <Browse editor={e} {...links} entries={e.books.entries}/>
}

function Browse({ editor: e, entries, tax, payables, billing, drafts }: LedgerProps & { entries: BookEntry[] }) {
  return <>
    <nav aria-label="Books views" className="books-tabs">
      <button aria-pressed={e.view === 'chart'} onClick={() => e.open('chart')}>Accounts</button>
      <button aria-pressed={e.view === 'periods'} onClick={() => e.open('periods')}>Periods</button>
      <button aria-pressed={e.view === 'entries'} onClick={() => e.open('entries')}>Entries</button>
      <button aria-pressed={e.view === 'trial'} onClick={() => e.open('trial')}>Trial balance</button>
      <button aria-pressed={e.view === 'history'} onClick={() => e.open('history')}>History</button>
      <button onClick={billing}>Billing</button>
      <button onClick={payables}>Payables</button>
      <button onClick={drafts}>Demand drafts</button>
      <button onClick={tax}>GST &amp; tax</button>
      <button aria-label="Refresh books" onClick={() => e.reload()}><RefreshCw size={16}/></button>
    </nav>
    {e.view === 'trial' ? <TrialBalance editor={e}/> : e.view === 'history' ? <section className="workspace-card workspace-stack">
      <h2>History</h2><History entries={entries}/>
    </section> : e.view === 'entries' ? <Entries editor={e}/> :
      e.view === 'periods' ? <Periods editor={e}/> :
      <Chart entries={entries} add={() => e.open('account')}/>}
  </>
}

function Ledger({ guards, ...links }: Links & { guards: Guards }) {
  const editor = useBooks(guards)
  return <main className="workspace-scroll">
    <div className="workspace-page workspace-stack books">
      <header className="books-row">
        <div><h1>Books</h1><p>{editor.books?.company?.legalName}</p></div>
        <span className="books-tag"><BookOpenCheck size={16}/>Practice · INR</span>
      </header>
      {editor.notice && <p role="status" className="workspace-status">{editor.notice}</p>}
      <Page editor={editor} {...links}/>
    </div>
  </main>
}

// Resolve the destination before mounting any editor or consuming a local request.
function useDestination() {
  const route = useContext(PromptRoute)
  const [tax, setTax] = useState<TaxIntent>()
  const [bill, openBill] = useState<BillingIntent>()
  const [ap, show] = useState<PayableIntent>()
  const [drafts, showDrafts] = useState<DraftIntent>()
  const supplier = useRef('')
  const pending = route?.pending?.task === 'books' ? route.pending : undefined
  const sale = pending && (billReviewPrompt(pending.text) ? { action: 'issue' } as const : billingPrompt(pending.text))
  const gst = pending && taxPrompt(pending.text)
  const request = pending && payablePrompt(pending.text)
  const draftRequest = pending && demandDraftPrompt(pending.text)
  useLayoutEffect(() => {
    if (!pending) return
    openBill(sale)
    setTax(gst)
    show(request?.currentSupplier && ap && supplier.current ? { ...request, supplier: supplier.current } : request)
    showDrafts(draftRequest)
    if (sale || gst || request || draftRequest) route?.clear()
  }, [pending])
  return { bill, openBill, tax, setTax, ap, show, supplier, drafts, showDrafts, opening: sale || gst || request || draftRequest }
}

export default function Books({ cart = [], ...guards }: Guards & {
  cart?: CartLine[]; previewSale?: { current: (() => void) | undefined }
}) {
  const { bill, openBill, tax, setTax, ap, show, supplier, drafts, showDrafts, opening } = useDestination()
  if (opening) return <p role="status">Opening Books…</p>
  if (drafts) return <DemandDrafts {...guards} intent={drafts} back={() => showDrafts(undefined)}/>
  if (bill) return <Suspense fallback={<p role="status">Loading billing…</p>}>
    <Billing guards={guards} intent={bill} back={() => openBill(undefined)}/>
  </Suspense>
  if (tax) return <TaxWorkspace guards={guards} cart={cart} intent={tax} back={() => setTax(undefined)}/>
  if (ap) return <Suspense fallback={<p role="status">Loading payables…</p>}>
    <Payables guards={guards} intent={ap} back={() => show(undefined)} remember={name => { supplier.current = name }}/>
  </Suspense>
  return <Ledger guards={guards} billing={() => openBill({ action: 'overview' })}
    drafts={() => showDrafts({ action: 'list' })} tax={() => setTax({ action: 'rules' })} payables={() => show({ action: 'overview' })}/>
}
