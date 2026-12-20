import { canIssue } from '../../shared/trials'
import type { StudioClient } from '../studioClient'
import { TrialLedger } from '../supply'

type Props = { client: StudioClient; runId: string; close: () => void; reload: () => Promise<void> }

export function TrialStock({ client, runId, close, reload }: Props) {
  const { book, siteId } = client
  const run = book.trials.runs.find(row => row.id === runId)
  if (!run) return null
  const name = run.sku + ' · ' + run.version
  const codes = run.formula.ingredients.flatMap(i => i.code && !i.transferFrom ? [i.code] : [])
  const links = new Map(book.links.map(link => [link.issueId, link.runId]))
  function match(issueId: string, summary: string, reason: string) {
    client.confirm({ action: 'linkTrialIssue', runId, issueId, reason },
      [name, summary, issueId, reason, 'Permanent match. No new inventory movement.'].join('\n'), close)
  }
  function refresh() {
    close()
    void reload().catch(() => {})
  }
  return <TrialLedger {...{ codes, name, runId, links, siteId, close, refresh }}
    active={canIssue(run) && run.chef === book.actor.username} match={book.actor.role === 'admin' && canIssue(run) ? match : undefined}/>
}
