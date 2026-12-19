import { accounts } from '../../shared/books'
import { parsePaise } from '../../shared/books/posting'
import { inr } from './amount'
import type { Editor } from './useBooks'

type Values = Editor['fields']
function draftLines(values: Values) {
  return Array.from({ length: Number(values.count ?? 2) }, (_, i) => ({
    code: values['code' + (i + 1)] ?? '',
    side: values['side' + (i + 1)] ?? (i === 1 ? 'credit' : 'debit'),
    paise: parsePaise(values['amount' + (i + 1)] ?? ''),
  }))
}

export function postingDraft({ view, fields }: Editor) {
  return { kind: view, date: fields.date, narration: fields.narration, lines: draftLines(fields) }
}

function lineControl(e: Editor, key: string, label: string, fallback = '') {
  return {
    'aria-label': label, className: 'workspace-control', required: true, value: e.fields[key] ?? fallback,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      e.edit({ ...e.fields, [key]: event.target.value }),
  }
}

function PostingLine({ e, n }: { e: Editor; n: number }) {
  const chart = accounts(e.books!.entries)
  const code = e.fields['code' + n]
  return <div className="book-line">
    <label className="workspace-label">Account {n}
      <select {...lineControl(e, 'code' + n, 'Account ' + n)}>
        <option value="">Choose account…</option>
        {code && !chart.some(a => a.code === code) && <option value={code}>Unknown · {code}</option>}
        {chart.map(a => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
      </select>
    </label>
    <label className="workspace-label">Side
      <select {...lineControl(e, 'side' + n, 'Side ' + n, n === 2 ? 'credit' : 'debit')}>
        <option value="debit">Debit</option><option value="credit">Credit</option>
      </select>
    </label>
    <label className="workspace-label">Amount (₹)
      <input inputMode="decimal" placeholder="0.00" {...lineControl(e, 'amount' + n, 'Amount ' + n)}/>
    </label>
  </div>
}

function Totals({ lines }: { lines: ReturnType<typeof draftLines> }) {
  const total = (side: string) => lines.reduce((sum, l) => sum + (l.side === side ? BigInt(l.paise ?? 0) : 0n), 0n)
  const debit = total('debit')
  const credit = total('credit')
  return <div className="books-row book-totals" aria-live="polite">
    <b>Debit {inr(debit)}</b><b>Credit {inr(credit)}</b>
    {lines.some(line => !line.paise) ? 'Check amounts' : debit === credit ? 'Balanced' : 'Difference ' + inr(debit - credit)}
  </div>
}

function changeCount(e: Editor, count: number) {
  const fields: Values = { ...e.fields, count: String(count) }
  for (const key of ['code', 'side', 'amount']) delete fields[key + (count + 1)]
  e.edit(fields)
}

export function PostingFields({ editor: e }: { editor: Editor }) {
  const lines = draftLines(e.fields)
  return <>
    <div className="workspace-fields">
      <label className="workspace-label">Posting date<input type="date" {...lineControl(e, 'date', 'Posting date')}/></label>
      <label className="workspace-label">Narration<input {...lineControl(e, 'narration', 'Narration')} placeholder="Describe this entry"/></label>
    </div>
    {lines.map((_, i) => <PostingLine e={e} n={i + 1} key={i}/>)}
    <div className="books-row">
      <button type="button" className="secondary" onClick={() => changeCount(e, lines.length + 1)}>Add line</button>
      {lines.length > 2 && <button type="button" className="secondary"
        onClick={() => changeCount(e, lines.length - 1)}>Remove last line</button>}
    </div>
    <Totals lines={lines}/>
  </>
}
