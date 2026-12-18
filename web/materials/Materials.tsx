import type { Settings } from '../../shared/settings'
import { Inventory } from './Inventory'
import { useInventory } from './useInventory'
import './materials.css'
import './stockBook.css'

export function Materials({ settings }: { settings: Settings }) {
  const { book, failed, refresh } = useInventory()
  return <main className="workspace-scroll"><div className="workspace-page workspace-stack stock-book">
    {failed && <p className="workspace-error" role="alert">
      Could not refresh materials. Check your connection before making changes. <button className="secondary" onClick={refresh}>Retry</button>
    </p>}
    {book ? <Inventory settings={settings} book={book} refresh={refresh}/> : !failed && <p role="status">Loading inventory…</p>}
  </div></main>
}
