import { useState, type FormEvent } from 'react'
import { tastingBlockers, type Observation } from '../../shared/trials'
import type { ReferenceWorksheet } from '../../shared/reference'
import { actorCanRecord, type View } from './model'
import { Choice, Field, Missing, Note } from './fields'
import { saveObservation } from './ObservationForm'
import { latestSheets, worksheetSection } from './worksheets'

type Grid = ReferenceWorksheet['grids'][number]
type GridProps = { grid: Grid; values?: Record<string, string>; editable: boolean }

function Cells({ grid, values, editable }: GridProps) {
  return <div className="workspace-table-scroll"><table className="workspace-table">
    <thead><tr>{grid.columns.map((col, i) => <th scope="col" key={i}>{col}</th>)}</tr></thead>
    <tbody>{grid.rows.map((row, index) => <tr key={index}>{row.map(({ field, target, multiline }, i) => {
      if (!field) return <td key={i}>{target}</td>
      const value = values?.[field] ?? ''
      const props = { className: 'workspace-control', name: 'cell:' + field, defaultValue: value,
        'aria-label': grid.columns[i] + ' · ' + (index + 1) + ' · ' + field }
      return <td key={field}>{!editable ? value : multiline ? <textarea rows={3} {...props}/> : <input {...props}/>}</td>
    })}</tr>)}</tbody>
  </table></div>
}

type Sheet = { page: ReferenceWorksheet; saved?: Observation; editable?: boolean }

export function Sheet({ page, saved, editable = false }: Sheet) {
  return <div className="workspace-stack">
    <h3>{page.title} · p. {page.page}{saved && ' · ' + saved.worksheet?.instance}</h3>
    {page.grids.map((grid, index) => <Cells key={index} grid={grid} editable={editable} values={saved?.worksheet?.fields}/>)}
  </div>
}

type Props = View & { pages: ReferenceWorksheet[]; leave: () => boolean }

function record(props: View, page: ReferenceWorksheet, instance: string, event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  const data = new FormData(event.currentTarget)
  const fields = Object.fromEntries([...data].filter(([name]) => name.startsWith('cell:'))
    .map(([key, value]) => [key.slice(5), String(value)]))
  saveObservation(props, {
    section: worksheetSection(page), actual: page.title + ' · ' + instance, result: 'Recorded',
    worksheet: { instance, page: page.page, fields }, correction: String(data.get('correction') ?? ''),
  })
}

function WorksheetForm({ page, view }: { page: ReferenceWorksheet; view: View }) {
  const sheets = latestSheets(view.run.observations, page.page)
  const [instance, set] = useState(() => sheets.keys().next().value ?? '1')
  const saved = sheets.get(instance.trim())
  const section = worksheetSection(page)
  const blockers = ['panel', 'assessment'].includes(section) ? tastingBlockers(view.run) : []
  const editable = actorCanRecord(view) && !blockers.length
  return <div className="workspace-stack">
    <Field label="Worksheet instance" list="trial-sheets" value={instance} onChange={e => set(e.target.value)}/>
    <datalist id="trial-sheets">{[...sheets.keys()].map(key => <option key={key}>{key}</option>)}</datalist>
    <Missing title="Tasting blocked" reasons={blockers}/>
    <form className="workspace-stack" key={saved?.id ?? 'new'} onSubmit={e => record(view, page, instance, e)}>
      <Sheet page={page} saved={saved} editable={editable}/>
      {editable && <>
        {saved && <Note label="Reason for this correction" name="correction" required/>}
        <button className="primary" disabled={view.client.busy || !instance.trim()}>Review worksheet</button>
      </>}
    </form>
  </div>
}

export function Worksheets({ pages, leave, ...view }: Props) {
  const [selected, set] = useState(pages[0]?.page)
  const page = pages.find(row => row.page === selected)
  if (!page) return null
  return <div className="workspace-stack">
    <p>Use 0 for zero, leave unanswered cells blank, use a dash or give a reason after N/A. A worksheet cannot sign a check.</p>
    <Choice label="Original worksheet" value={selected} onChange={e => { if (leave()) set(Number(e.target.value)) }}>
      {pages.map(row => <option key={row.page} value={row.page}>{row.page} · {row.title}</option>)}
    </Choice>
    <WorksheetForm view={view} page={page} key={selected}/>
  </div>
}
