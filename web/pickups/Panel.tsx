import { useState } from 'react'
import type { Authority } from '../../shared/preorders'
import { Fields } from './Fields'
import { Review, Status } from './Review'
import { usePickup, type Intent } from './usePickup'
import './pickups.css'

const titles = { book: 'booking', cancel: 'cancellation', fulfil: 'final billing' }
const options = { fulfil: 'Fulfil order', pickup: 'Check pickup', cancel: 'Cancel booking' } as const

function Selection({ grant, work }: { grant: Authority; work: ReturnType<typeof usePickup> }) {
  const [ref, change] = useState('')
  const reference = Number(ref.replace(/^b/i, ''))
  const choices = (Object.keys(options) as (keyof typeof options)[]).filter(a => grant.actions.includes(a))
  return <>
    <div className="actions">
      {grant.actions.includes('book') && <button className="primary" onClick={() => work.begin({ action: 'book' })}>Book pickup</button>}
      {grant.actions.some(key => ['book', 'cancel', 'fulfil'].includes(key)) &&
        <button className="secondary" onClick={() => work.begin({ action: 'recover' })}>Check last booking</button>}
    </div>
    {!!choices.length && <>
      <label>Booking reference<input value={ref} placeholder="B12" maxLength={9} onChange={e => change(e.target.value)}/></label>
      <div className="actions">{choices.map(action => <button className="secondary" key={action}
        disabled={!/^b?[1-9]\d{0,7}$/i.test(ref)} onClick={() => work.begin({ action, reference })}>{options[action]}</button>)}</div>
    </>}
  </>
}

function Draft({ work }: { work: ReturnType<typeof usePickup> }) {
  const { view, selection, review, form } = work
  if (!view || !selection) return null
  const title = titles[selection.kind]
  return <form autoComplete="off" ref={form} onSubmit={e => {
    e.preventDefault()
    work.inspect(new FormData(e.currentTarget))
  }}>
    <h3>{view.outlet} · {title}</h3>
    <fieldset disabled={!!review}><Fields view={view} {...selection}/></fieldset>
    {review && <Review value={review.value} kind={selection.kind}/>}
    <div className="actions">
      {review ? <>
        <button type="button" className="primary" onClick={work.confirm}>Confirm {title}</button>
        <button type="button" className="secondary" onClick={work.edit}>Edit details</button>
      </> : <button className="primary" type="submit">Review {title}</button>}
      <button className="secondary" type="button" onClick={work.clear}>Discard draft</button>
    </div>
  </form>
}

export function Pickups({ grant, intent }: { grant: Authority; intent: Intent }) {
  const work = usePickup(grant, intent)
  return <section className="workspace-card pickup-work" aria-label="Pre-order actions">
    <h3>Pickup orders</h3>
    <p>Use Ask AI for booking actions. Enter buyer information only in the private form.</p>
    <fieldset disabled={work.busy}>
      {!work.selection && <Selection grant={grant} work={work}/>}
      {work.pending && <p>Confirmation uncertain. Check the last booking or reconcile with the Owner before repeating.</p>}
      {work.result && <Status row={work.result}/>}
      <Draft work={work}/>
    </fieldset>
    {work.error && <p role="alert">{work.error}</p>}
  </section>
}
