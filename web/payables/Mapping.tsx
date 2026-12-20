import { accounts, type Books } from '../../shared/books'
import { labels, mappingSchema, roleCategory, suggestedCodes, type Mapping, type Role } from '../../shared/payableJournal'
import { Input } from './fields'

const roles = Object.keys(labels) as Role[]

export function readMapping(form: FormData) {
  const parsed = mappingSchema.safeParse(Object.fromEntries(roles.map(role => [role, form.get(role)])))
  if (!parsed.success) throw new RangeError(parsed.error.issues[0].message)
  return parsed.data
}

export function MappingFields({ books }: { books: Books }) {
  const chart = accounts(books.entries)
  return <>
    <p>Choose a code from the chart or enter a new one. Each role needs its own code. Review the accounts before adding them.</p>
    {(['asset', 'liability', 'expense'] as const).map(category =>
      <datalist key={category} id={'ap-' + category}>
        {chart.filter(row => row.category === category).map(row =>
          <option key={row.code} value={row.code}>{row.name}</option>)}
      </datalist>)}
    <div className="ap-columns">
      {roles.map(role => {
        const existing = chart.find(row => row.name.toLowerCase() === labels[role].toLowerCase()
          && row.category === roleCategory[role])
        return <Input key={role} name={role} label={labels[role]} max={20}
          list={'ap-' + roleCategory[role]} initial={existing?.code ?? suggestedCodes[role]}/>
      })}
    </div>
  </>
}

export function MappingReview({ books, mapping }: { books: Books; mapping: Mapping }) {
  const chart = accounts(books.entries)
  return <ul className="books-list">{roles.map(role => {
    const account = chart.find(item => item.code === mapping[role])
    return <li key={role}>
      <div><strong>{labels[role]}</strong><p>{mapping[role]} · {roleCategory[role]}</p></div>
      {account ? <span>Existing · {account.name}</span> : <span className="books-tag">New account</span>}
    </li>
  })}</ul>
}
