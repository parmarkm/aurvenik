import { useCallback, useEffect, useMemo, useState } from 'react'
import type { SupplyBook } from '../../shared/supply'
import type { SupplyIntent } from '../../shared/supplyPrompt'
import { ApiError } from '../request'
import { useDuty } from '../StaffGate'
import { useLiveUpdates } from '../useLiveUpdates'
import { readSupply } from './api'
import { actions, siteView } from './model'
import { Estimate } from './Estimate'
import { Editor } from './Editor'
import { Register } from './Register'
import './supply.css'

type Props = { request?: SupplyIntent; refresh: () => void }
const start: SupplyIntent = { action: 'stock' }

function useBook(enabled: boolean) {
  const [book, update] = useState<SupplyBook>()
  const [error, warn] = useState('')
  const [revision, bump] = useState(0)
  const reload = useCallback(() => bump(old => old + 1), [])
  useEffect(() => {
    if (!enabled) return
    let active = true
    readSupply().then(data => {
      if (!active) return
      update(data)
      warn('')
    }).catch(cause => {
      if (!active) return
      update(undefined)
      warn(cause instanceof ApiError ? cause.message : 'Could not load site stock. Check the connection.')
    })
    return () => { active = false }
  }, [revision, enabled])
  return { book, error, reload, reset: () => { update(undefined); reload() } }
}

type Sites = { book: SupplyBook; siteId: string; choose: (id: string) => void }

function Selector({ book, siteId, choose }: Sites) {
  return <div className="material-line">
    <div><h2>Site stock</h2><p>Trace deliveries, matched invoices and trial usage.</p></div>
    <label className="workspace-label">Site
      <select className="workspace-control" value={siteId} onChange={e => choose(e.target.value)}>
        <option value="">Choose a site</option>
        {book.sites.map(site => <option key={site.id} value={site.id}>{site.code} · {site.location}</option>)}
      </select>
    </label>
  </div>
}

type Controls = { intent: SupplyIntent; open: (request: SupplyIntent) => void }

function Actions({ open, intent }: Controls) {
  const options = ['delivery', 'invoice', 'issue', 'reconcile', 'spec', 'pick', 'file'] as const
  return <div className="material-tools">
    {options.map(action => <button key={action} className={action === 'delivery' ? 'primary' : 'secondary'}
      onClick={() => open({ action, code: intent.code })}>{actions[action]}</button>)}
  </div>
}

type Body = Sites & Controls & { reset: () => void; saved: () => void }

function Body({ book, siteId, open, intent, reset, saved }: Body) {
  const view = useMemo(() => siteView(book, siteId), [book, siteId])
  const close = () => open(start)
  return <>
    <Actions open={open} intent={intent}/>
    {intent.action === 'stock' || intent.action === 'file'
      ? <Register view={view} intent={intent} clear={close}/>
      : intent.action === 'pick' ? <Estimate view={view} intent={intent} close={close}/>
        : <Editor view={view} intent={intent} reset={reset} saved={saved} close={close}/>}
  </>
}

function useLocation(request: SupplyIntent, book?: SupplyBook) {
  const [selected, select] = useState<string>()
  const [intent, setIntent] = useState(request)
  const [notice, notify] = useState('')
  const sites = book?.sites ?? []
  const requested = request.site ? sites.find(site => site.code === request.site) : undefined
  const initial = request.site ? requested?.id : sites.length === 1 ? sites[0].id : undefined
  const siteId = sites.find(site => site.id === (selected ?? initial))?.id ?? ''
  const unavailable = !!request.site && !requested && selected === undefined
  function open(next: SupplyIntent) {
    notify('')
    setIntent(next)
  }
  function choose(id: string) {
    if (siteId || unavailable) open(start)
    select(id)
  }
  return { siteId, choose, open, intent, notice, notify, unavailable }
}

function chooseSite(intent: SupplyIntent, unavailable: boolean, empty: boolean) {
  if (unavailable) return 'This site is unavailable to this account. Check the code or ask the Owner.'
  if (empty) return 'No sites available. Ask the Owner to set up the company sites and check your assignments.'
  return 'Choose a site to continue with “' + actions[intent.action] + '”.'
}

export function SiteStock({ request = start, refresh }: Props) {
  const allowed = useDuty('materialReceipt')
  const { book, error, reload, reset } = useBook(allowed)
  const place = useLocation(request, book)
  useLiveUpdates(reload, allowed && ['stock', 'file'].includes(place.intent.action))
  if (!allowed) return <p role="alert" className="workspace-error">Ask the Owner to assign material receipt access.</p>
  if (error) return <p role="alert" className="workspace-error">{error} <button className="secondary" onClick={reload}>Retry</button></p>
  if (!book) return <p role="status">Loading site stock…</p>
  function restore() { place.open(start); reset(); refresh() }
  function saved() { restore(); place.notify(actions[place.intent.action] + ' saved.') }
  return <section className="supply-workspace workspace-card workspace-stack">
    <Selector {...place} book={book}/>
    {place.notice && <p role="status" className="workspace-status">{place.notice}</p>}
    {place.siteId ? <Body {...place} book={book} reset={restore} saved={saved}/>
      : <p role="status">{chooseSite(place.intent, place.unavailable, !book.sites.length)}</p>}
  </section>
}
