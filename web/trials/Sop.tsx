import type { SopInput, SopRelease, SopReview, TrialRun } from '../../shared/trials'
import { FormulaSummary } from '../formula'
import type { StudioClient } from '../studioClient'
import { Facts, stamp } from './fields'
import { Photo, Photos } from './Photos'
import { Design } from './Design'
import { Print } from './Print'

type Read = { client: StudioClient; release: SopRelease }
type Preview = { client: StudioClient; run: TrialRun; review: Omit<SopInput, 'reviewRevision'> }

export function status(release: SopRelease) {
  return release.withdrawal ? 'Withdrawn' : release.supersededBy ? 'Superseded' : 'Approved for kitchen'
}

export function Signatures({ review }: { review: SopReview }) {
  return <div>
    <h3>Signatures</h3>
    {review.signatures.map(({ operator, at, role }, i) => <p key={i}>{role} · {operator} · {stamp(at)}</p>)}
  </div>
}

export function Instructions({ run, client, review }: Preview) {
  return <div className="workspace-stack">
    <Photos ids={review.approvedPhotos} client={client}/>
    <FormulaSummary formula={run.formula} renderPhoto={id => <Photo client={client} id={id}/>}/>
    {review.notes && <article><h3>Instructions and reconciliation</h3>
      <p style={{ whiteSpace: 'pre-wrap' }}>{review.notes}</p>
    </article>}
    <div>
      <h3>Final check sheet</h3>
      {run.formula.steps.map((s, i) => <p key={s.id}>□ {i + 1}. {s.check} · {s.endpoint}</p>)}
      <p>□ {run.formula.acceptance}</p>
      <p>□ {run.formula.packing} · {run.formula.holding} · {run.formula.dispatch}</p>
    </div>
  </div>
}

function identity({ client, release }: Read) {
  const site = client.book.sites.find(row => row.id === release.siteId)
  return [site?.code, release.sku, release.version, status(release)].join(' · ')
}

function Calibration() {
  return <figure>
    <figcaption>Actual size · print at 100% and verify the 35.4 mm line with a ruler.</figcaption>
    <div style={{ width: '35.4mm', height: '4mm', border: '.25mm solid black', borderTop: 0 }}/>
  </figure>
}

export function Sop({ release, client }: Read) {
  const { review } = release
  const run = client.book.trials.runs.find(r => r.id === review.selectedId)
  if (!run) return <p role="alert">The selected trial is missing. Check the restored history.</p>
  const title = identity({ client, release })
  const instructions = <div className="workspace-stack">
    <Facts values={{ SOP: release.sopId, 'Effective from': stamp(release.effectiveAt),
      'Selected trial': run.version, 'Draft revision': run.draftRevision, Branch: run.branch }}/>
    <Instructions client={client} review={review} run={{ ...run, formula: release.formula }}/>
    <Signatures review={review}/>
    <Calibration/>
  </div>
  return <article className="workspace-stack">
    <div className="trial-line">
      <h2>{title}</h2>
      <Print title={title}>{instructions}</Print>
    </div>
    <Design client={client} run={run}/>
    {instructions}
  </article>
}
