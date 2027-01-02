import { Store, Warehouse } from 'lucide-react'
import { supportsPosition, type Mapping, type Position, type Workforce } from '../../shared/workforce'
import { siteText } from './summary'

type SiteProps = { book: Workforce; mapping: Mapping }

export function SiteSummary({ book, mapping }: SiteProps) {
  return <dl className="people-sites">
    <div><dt><Warehouse size={17}/>Bakery</dt><dd>{siteText(book, mapping.bakeryId)}</dd></div>
    <div><dt><Store size={17}/>Outlet</dt><dd>{siteText(book, mapping.outletId)}</dd></div>
  </dl>
}

export function SiteCard({ book, edit }: { book: Workforce; edit: () => void }) {
  const mapping = book.mapping ?? { bakeryId: '', outletId: '' }
  const complete = mapping.bakeryId && mapping.outletId
  return <aside className="workspace-card workspace-stack">
    <h2>Operating sites</h2>
    <SiteSummary book={book} mapping={mapping}/>
    {!complete && <button className="secondary" onClick={edit}>Set up sites</button>}
    <p>{complete ? 'These sites are fixed to preserve stock history.'
      : 'Choose where staff receive materials, move products and review shortages.'}</p>
  </aside>
}

type Picker = SiteProps & { update: (mapping: Mapping) => void }

function SitePicker({ position, book, mapping, update }: Picker & { position: Position }) {
  const bakery = position === 'bakery'
  const key = bakery ? 'bakeryId' : 'outletId'
  const sites = book.sites.filter(site => supportsPosition(site, position))
  return <div>
    <label className="workspace-label">{bakery ? 'Bakery site' : 'Outlet site'}
      <select className="workspace-control" disabled={!!book.mapping?.[key] || !sites.length}
        value={mapping[key]} onChange={e => update({ ...mapping, [key]: e.currentTarget.value })}>
        <option value="">Not assigned</option>
        {sites.map(site => <option key={site.id} value={site.id}>{siteText(book, site.id)}</option>)}
      </select>
    </label>
    {!sites.length && <p>Record a compatible {position} site in General first.</p>}
  </div>
}

export function SiteFields({ outletRequired, ...props }: Picker & { outletRequired?: boolean }) {
  if (outletRequired) return <>
    <p>Choose an outlet for the counter. The bakery is optional.</p>
    <SitePicker {...props} position="outlet"/>
    {props.book.sites.some(site => supportsPosition(site, 'bakery')) && <SitePicker {...props} position="bakery"/>}
    <p>Once confirmed, each site stays fixed to preserve stock history.</p>
  </>
  return <>
    <p>Choose at least one site. Both positions can share a site if it supports both activities.</p>
    <SitePicker {...props} position="bakery"/>
    <SitePicker {...props} position="outlet"/>
    <p>Once confirmed, each site stays fixed to preserve stock history.</p>
  </>
}
