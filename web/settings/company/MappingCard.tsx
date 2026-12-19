import { useCallback, useEffect, useRef, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import type { MappingPreview } from '../../../shared/mapping'
import { request } from '../../request'
import type { CompanyRequest } from './companyRequest'
import { MappingResults } from './MappingResults'
import './mapping.css'

function useMapping(proposal?: CompanyRequest) {
  const [data, show] = useState<MappingPreview>()
  const [status, mark] = useState<'ready' | 'loading' | 'failed'>('ready')
  const sequence = useRef(0)
  const preview = useCallback(async (page = 1) => {
    const current = ++sequence.current
    mark('loading')
    try {
      const result = await request<MappingPreview>('/api/company/mapping?page=' + page)
      if (current !== sequence.current) return
      show(result)
      mark('ready')
    } catch {
      if (current === sequence.current) mark('failed')
    }
  }, [])
  useEffect(() => { if (proposal?.mapping) void preview() }, [proposal, preview])
  return { data, status, preview }
}

function Navigation({ data, preview }: ReturnType<typeof useMapping>) {
  if (!data || data.pages < 2) return null
  return <nav className="mapping-nav" aria-label="Mapping pages">
    <button disabled={data.page <= 1} className="secondary" onClick={() => preview(data.page - 1)}>Previous</button>
    <span>Page {data.page} of {data.pages}</span>
    <button disabled={data.page >= data.pages} className="secondary" onClick={() => preview(data.page + 1)}>Next</button>
  </nav>
}

export function MappingCard({ proposal }: { proposal?: CompanyRequest }) {
  const state = useMapping(proposal)
  const ref = useRef<HTMLElement>(null)
  const { data, status, preview } = state
  useEffect(() => {
    if (status === 'loading') ref.current?.scrollIntoView({ block: 'start' })
  }, [status])
  return <section ref={ref} className="settings-card company" aria-label="Record mapping">
    <header><ClipboardList size={22} aria-hidden/>
      <div><h2>Record mapping</h2><p>Preview paid sales, supplier bills and completed production. No records will be changed.</p></div>
    </header>
    <div className="settings-body">
      <button className="secondary" disabled={status === 'loading'} onClick={() => preview()}>
        {status === 'loading' ? 'Reading records…' : data ? 'Refresh mapping' : 'Preview mapping'}
      </button>
      {status === 'failed' && <p role="alert">Could not load this preview. Check the counter connection and try again.</p>}
      {data && status === 'ready' && <><MappingResults data={data}/><Navigation {...state}/></>}
    </div>
  </section>
}
