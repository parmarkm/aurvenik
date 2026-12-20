import type { SopRelease, SopReview } from '../../shared/trials'
import { canReview, type View } from './model'
import { Actuals } from './Compare'
import { Instructions, Signatures, status } from './Sop'
import { Photo } from './Photos'
import { Check } from './fields'

type Props = View & { review: SopReview; edit: () => void; prior?: SopRelease }

function sign({ client, review, run, prior }: Props, quality: boolean) {
  const { id: reviewId, revision, snapshot, productionRevision } = review
  const target = { reviewId, revision, snapshot }
  const exact = run.sku + ' · ' + run.version + ' · ' + snapshot
  if (!quality) return client.confirm({ action: 'signReview', ...target }, 'Sign quality review for ' + exact)
  const from = prior ? ' Replace ' + prior.version + ' · ' + status(prior) + '.' : ''
  client.confirm({ action: 'promoteTrial', ...target, productionRevision },
    'Approve ' + exact + ' for kitchen use.' + from + ' Stock, pricing, GTIN and menu stay unchanged.',
    () => client.go('production', { action: 'renderSop', sku: run.sku }))
}

function Attestation(props: Props) {
  const { client, review } = props
  const quality = review.signatures.some(s => s.role === 'quality')
  const actor = client.book.actor
  if (!canReview(client)) return <p>Quality sign-off requires the Executive Chef or Owner.</p>
  if (quality && actor.role !== 'admin') return <p>Quality signed. Ask the Owner to authorize release.</p>
  return <form className="workspace-stack" onSubmit={e => { e.preventDefault(); sign(props, quality) }}>
    <Check label={actor.username + ' · I have reviewed these exact instructions and evidence'} required/>
    <button disabled={client.busy} className="primary">
      {quality ? 'Approve as production recipe' : 'Sign quality review'}
    </button>
  </form>
}

export function SignOff(props: Props) {
  const { run, client, review, edit } = props
  const other = client.book.trials.runs.filter(row => review.supportingIds.includes(row.id))
  return <div className="workspace-stack">
    <h3>Review {review.revision} · {run.version} with {other.map(row => row.version).join(' and ')}</h3>
    <small>Reviewed snapshot · {review.snapshot}</small>
    <Actuals runs={[run, ...other]}/>
    {review.attachmentId && <Photo client={client} id={review.attachmentId}/>}
    <Instructions {...props}/>
    <Signatures review={review}/>
    <p>Kitchen approval leaves stock, menu, price, retail identifiers and shelf life unchanged.</p>
    <Attestation {...props}/>
    {canReview(client) && <button className="secondary" onClick={edit}>Edit proposed SOP</button>}
  </div>
}
