import { useEffect, useRef, useState } from 'react'
import type { SupplyIntent } from '../../shared/supplyPrompt'
import { Modal } from '../Modal'
import { Attachment } from './Evidence'
import { Facts } from './Facts'
import { SupplyForm } from './forms'
import { actions, type View } from './model'
import { useApproval } from './useApproval'

type Controls = { close: () => void; reset: () => void }
type Props = Controls & { view: View; intent: SupplyIntent; saved: () => void }
type Flow = ReturnType<typeof useApproval>

function Review({ view, flow }: { view: View; flow: Flow }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus() }, [])
  if (!flow.draft) return null
  const { input, differences } = flow.draft
  return <>
    <h3 ref={title} tabIndex={-1}>Review before saving</h3>
    <Facts view={view} change={input.change} differences={differences}/>
    {input.evidence && <p>Attached evidence · {input.evidence.name}</p>}
  </>
}

function Controls({ flow, reset, close }: Controls & { flow: Flow }) {
  const { draft, locked, busy, error, save, edit } = flow
  return <>
    {error && <p role="alert" className="workspace-error">{error.message}</p>}
    <div className="actions">
      {!locked && <button className="secondary" onClick={close}>Cancel</button>}
      {error?.reload ? <button className="primary" onClick={reset}>Reload site stock</button>
        : draft && <>
          {!locked && <button className="secondary" onClick={edit}>Edit</button>}
          <button className="primary" disabled={busy} onClick={() => void save(draft.input)}>
            {busy ? 'Saving…' : error?.retry ? 'Retry save' : 'Confirm changes'}
          </button>
        </>}
    </div>
  </>
}

export function Editor({ view: snapshot, intent, close, reset, saved }: Props) {
  // An in-flight background refresh must not change the revision or evidence under review.
  const [view] = useState(snapshot)
  const flow = useApproval(view, saved, reset)
  return <Modal title={actions[intent.action]} close={flow.locked ? undefined : close}>
    <div className="supply-workspace workspace-stack">
      <strong>{view.site?.code} · {view.site?.location}</strong>
      <div className="workspace-stack" hidden={!!flow.draft}>
        <Attachment {...flow.file}/>
        <fieldset disabled={flow.waiting || !!flow.draft}>
          <SupplyForm book={view.book} siteId={view.siteId} intent={intent} review={flow.review}/>
        </fieldset>
      </div>
      {flow.draft && <Review flow={flow} view={view}/>}
      <Controls flow={flow} close={close} reset={reset}/>
    </div>
  </Modal>
}
