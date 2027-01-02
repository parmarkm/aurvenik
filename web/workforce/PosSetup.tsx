import { Store } from 'lucide-react'
import { useEffect, useState } from 'react'
import { supportsPosition, type PosSites, type Workforce } from '../../shared/workforce'
import { request } from '../request'
import { Editor } from './Editor'
import { SiteSummary } from './Sites'
import { siteText } from './summary'
import './people.css'

type Props = { general: () => void }
type Setup = { view: PosSites; linked: boolean }

async function readSetup(): Promise<Setup> {
  const view = await request<PosSites>('/api/settings/pos')
  // Registering any operating site already requires a confirmed brand link.
  if (!view.company || view.sites.length) return { view, linked: !!view.company }
  const brand = await request<{ companyId: string } | null>('/api/company/brand')
  return { view, linked: brand?.companyId === view.company.id }
}

function useSetup() {
  const [version, setVersion] = useState(0)
  const [data, set] = useState<Setup | null>()
  useEffect(() => {
    let active = true
    readSetup().then(result => { if (active) set(result) })
      .catch(() => { if (active) set(null) })
    return () => { active = false }
  }, [version])
  function reload() {
    set(undefined)
    setVersion(value => value + 1)
  }
  return { data, reload }
}

function nextStep({ view, linked }: Setup) {
  if (!view.company) return ['Register the company', 'In General, add the registered name under Legal company.']
  if (!linked) return ['Link the trading brand', 'In General, review and confirm the Trading brand link.']
  if (!view.sites.some(site => supportsPosition(site, 'outlet'))) {
    return ['Add an outlet site', 'In General, add an operating site with café service, retail or wholesale.']
  }
}

function Assign({ book, reload }: { book: Workforce; reload: () => void }) {
  const [editing, edit] = useState(false)
  const mapping = book.mapping ?? { bakeryId: '', outletId: '' }
  return <>
    <div>
      <h3>Available outlet sites</h3>
      <ul className="people-sites">
        {book.sites.filter(site => supportsPosition(site, 'outlet')).map(site =>
          <li key={site.id}>{siteText(book, site.id)}</li>)}
      </ul>
      <p>Choose the outlet for this counter. Each assignment is permanent. The bakery is optional.</p>
    </div>
    <button className="primary" onClick={() => edit(true)}>Set up sites</button>
    {editing && <Editor outletRequired book={book} initial={{ change: { kind: 'mapping', mapping } }}
      close={() => edit(false)} saved={reload} reload={reload}/>}
  </>
}

function Sites({ setup, general, reload }: Props & { setup: Setup; reload: () => void }) {
  const missing = nextStep(setup)
  if (missing) return <>
    <div><h3>{missing[0]}</h3><p>{missing[1]} Return to POS to assign the outlet.</p></div>
    <button className="primary" onClick={general}>Open General</button>
  </>
  // The mapping branch of the shared editor needs revisions, never personnel.
  const { directoryRevision, ...view } = setup.view
  const book: Workforce = { ...view, directory: { revision: directoryRevision, accounts: [] }, employees: [], history: [] }
  if (!book.mapping?.outletId) return <Assign book={book} reload={reload}/>
  return <>
    <div role="status"><h3>Outlet assigned</h3><p>Return to Point of sale and open Member to check the setup.</p></div>
    <SiteSummary book={book} mapping={book.mapping}/>
    <p>Confirmed sites stay fixed to preserve stock history.</p>
  </>
}

export function PosSetup({ general }: Props) {
  const { data, reload } = useSetup()
  return <section className="settings-card company" aria-label="POS outlet">
    <header><Store size={22} aria-hidden/>
      <div><h2>POS outlet</h2><p>Register sites in General, then assign the sales outlet here.</p></div>
    </header>
    <div className="settings-body">
      {data?.view.company && <div><h3>Legal company</h3><p>{data.view.company.legalName}</p></div>}
      {data === undefined ? <p role="status">Loading POS settings…</p> : data
        ? <Sites setup={data} general={general} reload={reload}/>
        : <><p role="alert">Could not load POS settings.</p>
          <button className="secondary" onClick={reload}>Retry</button></>}
    </div>
  </section>
}
