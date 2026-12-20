import { useState } from 'react'
import type { Reference, ReferenceGuide, ReferencePage } from '../../shared/reference'
import { file } from './api'

type Props = { book: Reference; guide: ReferenceGuide; section?: string }

function matches({ pages }: Reference, guide: ReferenceGuide, query: string) {
  const find = query.toLowerCase().trim()
  const rank = (row: ReferencePage) => {
    const local = row.page >= guide.first && row.page <= guide.last
    const heading = row.titles.join(' ').toLowerCase()
    if (find && row.page.toString() === find) return 5
    if (find && heading.includes(find)) return local ? 4 : 2
    return !find || row.text.toLowerCase().includes(find) ? local ? 3 : 1 : 0
  }
  return pages.map(row => ({ row, score: rank(row) })).filter(row => row.score)
    .sort((a, b) => b.score - a.score).map(hit => hit.row)
}

function Artwork({ guide }: Pick<Props, 'guide'>) {
  return <div className="studio-images">
    {([guide.cover, guide.designSheet]).map((id, i) =>
      <a key={i} target="_blank" rel="noreferrer" href={file(id)}>
        <img src={file(id)} alt={i ? 'Design sheet' : 'Reference finish'}/>
        {i ? 'Design sheet' : 'Illustrative finish'}
      </a>)}
  </div>
}

export function Guide({ book, guide, section }: Props) {
  const [search, set] = useState(section ?? '')
  const [number, select] = useState(0)
  const results = matches(book, guide, search)
  const page = results.find(row => row.page === number) ?? results[0]
  return <>
    <div className="studio-grid">
      <label className="workspace-label">Search guide
        <input type="search" className="workspace-control" value={search} placeholder="Chapter, instruction or original page"
          onChange={e => { set(e.target.value); select(0) }}/>
      </label>
      <label className="workspace-label">Original page
        <select className="workspace-control" value={page?.page ?? ''} onChange={e => select(Number(e.target.value))}>
          {results.map(row => <option key={row.page} value={row.page}>{row.page} · {row.titles.join(' · ') || row.text.slice(0, 42)}</option>)}
        </select>
      </label>
    </div>
    {page ? <Page book={book} page={page}/> : <p role="status">No matching pages. Try a shorter search.</p>}
    <Artwork guide={guide}/>
  </>
}

function Page({ page, book }: { page: ReferencePage; book: Reference }) {
  return <article className="studio-page">
    <div className="workspace-fields">
      <strong>Original page {page.page} · PDF page {page.pdfPage}</strong>
      <a href={file(book.pdf) + '#page=' + page.pdfPage} target="_blank" rel="noreferrer">Open PDF</a>
    </div>
    <p tabIndex={0}>{page.text}</p>
  </article>
}
