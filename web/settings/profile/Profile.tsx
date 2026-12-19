import { useEffect, useRef, useState } from 'react'
import { Building2 } from 'lucide-react'
import { sections } from './fields'
import type { ProfileSection, ProfileSnapshot } from '../../../shared/profile'
import type { ProfileIntent } from '../../../shared/profilePrompt'
import type { TradingBrand } from '../../../shared/tradingBrand'
import { request } from '../../request'
import { Register } from './Register'
import './profile.css'

type Props = { dirty: boolean; intent: ProfileIntent; mark: (dirty: boolean) => void; open: (intent: ProfileIntent) => void }
type Loaded = { data: ProfileSnapshot; brand: TradingBrand | null }

async function fetchProfile() {
  const data = await request<ProfileSnapshot>('/api/company/profile')
  const brand = data.company ? await request<TradingBrand | null>('/api/company/brand') : null
  return { data, brand }
}

function useProfile({ open, mark, intent }: Props) {
  const [loaded, load] = useState<Loaded>()
  const [failed, fail] = useState(false)
  const [saved, notify] = useState(false)
  async function read() {
    fail(false)
    try {
      load(await fetchProfile())
    } catch { fail(true) }
  }
  const refresh = async (success = true) => {
    mark(false)
    open({ section: intent.section, action: 'show' })
    load(undefined)
    notify(success)
    await read()
  }
  useEffect(() => { void read() }, [])
  const flag = (dirty: boolean) => {
    if (dirty) notify(false)
    mark(dirty)
  }
  return { loaded, failed, saved, refresh, read, flag }
}

const compact: Record<ProfileSection, string> = {
  details: 'Information', contacts: 'Contacts', directors: 'Directors',
  banks: 'Bank accounts', licences: 'Tax & licences', documents: 'Documents',
}

function Navigation({ intent, open, dirty }: Props) {
  return <nav className="profile-nav" aria-label="Company sections">
    {(Object.keys(sections) as ProfileSection[]).map(section =>
      <button key={section} className="secondary" aria-label={sections[section].title} disabled={dirty}
        aria-pressed={intent.section === section} onClick={() => open({ section, action: 'show' })}>
        <span>{sections[section].title}</span><span className="profile-short">{compact[section]}</span>
      </button>)}
  </nav>
}

export default function Profile(props: Props) {
  const { loaded, failed, saved, refresh, read, flag } = useProfile(props)
  const company = loaded?.data.company
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (loaded && window.matchMedia('(max-width: 800px)').matches) panel.current?.scrollIntoView({ block: 'start' })
  }, [loaded, props.intent])
  return <section ref={panel} className="settings-card company profile" aria-label="Company profile">
    <header>
      <Building2 aria-hidden size={22}/>
      <div><h2>{company?.legalName ?? 'Company profile'}</h2>
        {company && <p>Private limited company · {loaded?.brand?.currentName || 'No linked brand'}</p>}
      </div>
    </header>
    {company && <Navigation {...props}/>}
    {saved && <p role="status" className="profile-success">Profile saved</p>}
    {failed ? <div className="settings-body">
      <p role="alert">Unable to load company profile.</p><button className="secondary" onClick={read}>Retry</button>
    </div> : !loaded ? <p className="settings-body" role="status">Loading profile…</p> :
      !company ? <p className="settings-body">Record the legal company in General first.</p> :
        <Register key={props.intent.section + props.intent.recordId} {...props} mark={flag} data={loaded.data} refresh={refresh}/>}
  </section>
}
