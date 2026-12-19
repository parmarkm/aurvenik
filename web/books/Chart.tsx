import { Plus } from 'lucide-react'
import { accounts, categories, type BookEntry } from '../../shared/books'
import type { Editor } from './useBooks'

export function AccountFields({ editor }: { editor: Editor }) {
  const { fields, edit } = editor
  function input(key: string) {
    return {
      className: 'workspace-control', required: true, value: fields[key] ?? '',
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => edit({ ...fields, [key]: e.target.value }),
    }
  }
  return <div className="workspace-fields">
    <label className="workspace-label">Account code<input {...input('code')} maxLength={20} placeholder="1100"/></label>
    <label className="workspace-label">Account name<input {...input('name')} maxLength={100} placeholder="Bank"/></label>
    <label className="workspace-label">Account class<select aria-label="Account class" {...input('category')}>
      <option value="">Choose a class…</option>
      {categories.map(c => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
    </select></label>
  </div>
}

export function Chart({ entries, add }: { entries: BookEntry[]; add: () => void }) {
  const rows = accounts(entries)
  return <section className="workspace-card workspace-stack">
    <div className="books-row">
      <h2>Chart of accounts</h2>
      <button type="button" className="primary" onClick={add}><Plus size={18}/>Add account</button>
    </div>
    {!rows.length ? <p>Start with a bank or cash account, then add the accounts you need for your opening balances.</p> :
      <ul className="books-list">
        {rows.map(row => <li key={row.code}>
          <span><small>{row.code}</small> <b>{row.name}</b></span>
          <span className="books-tag">{row.category}</span>
        </li>)}
      </ul>}
  </section>
}
