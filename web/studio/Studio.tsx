import { useCallback, useEffect, useRef, useState } from 'react'
import type { StudioBook, StudioReceipt } from '../../shared/studio'
import type { StudioClient } from '../studioClient'
import { Library } from '../formula'
import { Production, Trials } from '../trials'
import { newId } from '../operation'
import { useStaff } from '../StaffGate'
import { ApiError } from '../request'
import { Imports } from './Imports'
import { EvidencePicker, type Picker } from './Evidence'
import { TrialStock } from './TrialStock'
import { References } from './References'
import { file, read, reference } from './api'
import { Review, type Proposal } from './Review'
import type { useStudio } from './navigation'

type Props = Pick<StudioClient, 'legacy' | 'go' | 'onLeave'> & { page: ReturnType<typeof useStudio>['page'] }
type Ready = Props & { book: StudioBook; reload: () => Promise<void> }

function useRecords() {
  const [book, set] = useState<StudioBook>()
  const [error, fail] = useState('')
  const last = useRef(0)
  const reload = useCallback(async () => {
    const id = ++last.current
    try {
      const next = await read()
      if (id !== last.current) return
      set(next)
      fail('')
    } catch (err) {
      if (id !== last.current) return
      if (err instanceof ApiError && [401, 403].includes(err.status)) set(undefined)
      fail(err instanceof ApiError ? err.message : 'Unable to load the recipe library. Check the connection.')
      throw err
    }
  }, [])
  useEffect(() => {
    void reload().catch(() => {})
    return () => { last.current++ }
  }, [reload])
  return { book, reload, error }
}

function Screen({ client, page }: { client: StudioClient; page: Props['page'] }) {
  if (page.view === 'import') return <Imports {...client}/>
  if (page.view === 'production') return <Production {...client}/>
  if (page.view === 'trials') return <Trials {...client}/>
  return <>
    {page.intent?.action === 'getReference' && <References {...client}/>}
    <Library {...client}/>
    {page.intent?.action !== 'getReference' && !page.initial && <References {...client}/>}
  </>
}

function useStudioClient({ book, page, legacy, go, onLeave }: Ready) {
  const [proposal, review] = useState<Proposal>()
  const [picker, pick] = useState<Picker>()
  const [runId, inventory] = useState('')
  const [notice, notify] = useState('')
  const siteId = book.sites[0].id
  const client: StudioClient = {
    siteId, book, legacy, onLeave, file, reference, go, inventory, intent: page.intent, initial: page.initial,
    busy: !!proposal || !!picker, attach: (target, saved) => pick({ target, saved }),
    confirm: (change, summary, saved) => {
      const input = { change, siteId, operationId: newId(), revision: book.revision }
      review({ input, summary, saved })
    },
  }
  function complete(receipt: StudioReceipt) {
    notify('Saved · ' + receipt.action.replace(/([A-Z])/g, ' $1').toLowerCase() + ' · Revision ' + receipt.revision)
    pick(undefined)
    review(undefined)
    proposal?.saved?.(receipt)
  }
  return { proposal, review, picker, pick, client, complete, notice, runId, inventory }
}

function Workspace(props: Ready) {
  const flow = useStudioClient(props)
  const { client, proposal, picker, complete, runId, notice } = flow
  const { book, page } = props
  const site = book.sites[0]
  return <div className="studio workspace-stack">
    <header><strong>{site.code} · {site.location}</strong> · Trial record only · inventory unchanged unless you confirm a stock action</header>
    {notice && <p role="status" className="workspace-status">{notice}</p>}
    <Screen key={page.key} page={page} client={client}/>
    {picker && <EvidencePicker client={client} picker={picker} close={() => flow.pick(undefined)}/>}
    {runId && <TrialStock client={client} runId={runId} close={() => flow.inventory('')} reload={props.reload}/>}
    {proposal && <Review proposal={proposal} close={() => flow.review(undefined)} complete={complete}
      actor={book.actor.username} site={site.code} reload={props.reload}/>}
  </div>
}

export function Studio(props: Props) {
  const { book, error, reload } = useRecords()
  const { user } = useStaff()
  if (!error && !book) return <p role="status">Loading private recipes…</p>
  if (!book || book.actor.username !== user?.username) return <p role="alert">{error || 'Sign in to continue.'}
    <button className="secondary" onClick={() => void reload().catch(() => {})}>Retry</button></p>
  if (!book.sites.length) return <p role="status">Ask the Owner to confirm the bakery site in Staff → Employees.</p>
  return <>
    {error && <p role="alert" className="workspace-error">{error}
      <button className="secondary" onClick={() => void reload().catch(() => {})}>Retry</button></p>}
    <Workspace {...props} book={book} reload={reload}/>
  </>
}
